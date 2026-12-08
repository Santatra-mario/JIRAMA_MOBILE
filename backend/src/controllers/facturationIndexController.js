const pool = require('../config/db');
const { logAudit } = require('../utils/auditLogger');
const idPositif = (v) => Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : null;
const moisValide = (v) => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

async function getIndexFacturationMensuelle(req, res) {
  const compteurId = idPositif(req.query.compteur_id);
  const annee = /^\d{4}$/.test(String(req.query.annee || '')) ? String(req.query.annee) : null;
  if (!compteurId) return res.status(400).json({ status: 'error', message: 'Identifiant du compteur invalide.' });
  try {
    const result = await pool.query(`SELECT f.*, f.periode::text AS periode_iso,
      f.date_index_precedent::text AS date_index_precedent_iso,
      f.date_index_final::text AS date_index_final_iso,
      c.numero_compteur, c.type AS type_compteur
      FROM index_facturation_mensuelle f JOIN compteurs c ON c.id=f.compteur_id
      WHERE f.compteur_id=$1 AND ($2::text IS NULL OR EXTRACT(YEAR FROM f.periode)::text=$2)
      ORDER BY f.periode DESC`, [compteurId, annee]);
    return res.json({ status: 'success', data: result.rows });
  } catch (e) { console.error('getIndexFacturationMensuelle', e); return res.status(500).json({ status: 'error', message: 'Impossible de charger les index de facturation.' }); }
}

async function validerIndexFacturationMensuelle(req, res) {
  const compteurId=idPositif(req.body?.compteur_id), releveId=idPositif(req.body?.releve_id), mois=req.body?.periode;
  if (!compteurId || !releveId || !moisValide(mois)) return res.status(400).json({ status:'error', message:'Compteur, relevé et période mensuelle AAAA-MM obligatoires.' });
  const periode=`${mois}-01`, client=await pool.connect();
  try {
    await client.query('BEGIN');
    const rr=await client.query(`SELECT r.id,r.compteur_id,r.nouvel_index,r.date_releve::text AS date_releve
      FROM releves r WHERE r.id=$1 AND r.compteur_id=$2 FOR UPDATE`,[releveId,compteurId]);
    const r=rr.rows[0];
    if(!r || r.nouvel_index===null || !Number.isFinite(Number(r.nouvel_index)) || Number(r.nouvel_index)<0){ await client.query('ROLLBACK'); return res.status(404).json({status:'error',message:'Relevé réel introuvable ou index invalide.'}); }
    const date=String(r.date_releve).slice(0,10), next=new Date(Date.UTC(Number(mois.slice(0,4)),Number(mois.slice(5,7)),1)).toISOString().slice(0,10);
    if(date<periode || date>=next){ await client.query('ROLLBACK'); return res.status(400).json({status:'error',message:'Le relevé choisi doit appartenir au mois de facturation.'}); }
    const pr=await client.query(`SELECT periode::text AS periode,index_final,date_index_final::text AS date_index_final
      FROM index_facturation_mensuelle WHERE compteur_id=$1 AND periode<$2::date
      ORDER BY periode DESC LIMIT 1 FOR UPDATE`,[compteurId,periode]);
    const previous=pr.rows[0];
    if(!previous){ await client.query('ROLLBACK'); return res.status(409).json({status:'error',message:'Aucun index de facturation précédent validé. Initialisez d’abord la référence de facturation.'}); }
    const oldIndex=Number(previous.index_final), newIndex=Number(r.nouvel_index);
    if(newIndex<oldIndex){ await client.query('ROLLBACK'); return res.status(409).json({status:'error',message:'Index inférieur à la référence précédente : vérification obligatoire.'}); }
    const consommation=Number((newIndex-oldIndex).toFixed(3));
    const ins=await client.query(`INSERT INTO index_facturation_mensuelle
      (compteur_id,periode,releve_id,index_precedent,date_index_precedent,index_final,date_index_final,consommation,valide_par)
      VALUES($1,$2::date,$3,$4,$5::date,$6,$7::date,$8,$9)
      RETURNING *`,[compteurId,periode,releveId,oldIndex,previous.date_index_final,newIndex,date,consommation,req.user.id]);
    await client.query('COMMIT');
    await logAudit({actorId:req.user.id,actorRole:req.user.role,action:'INDEX_FACTURATION_MENSUELLE_VALIDE',resourceType:'index_facturation_mensuelle',resourceId:ins.rows[0].id,details:{compteur_id:compteurId,periode:mois,releve_id:releveId,consommation}});
    return res.status(201).json({status:'success',message:'Index mensuel validé séparément des relevés intermédiaires.',data:ins.rows[0]});
  } catch(e) { await client.query('ROLLBACK').catch(()=>{}); if(e.code==='23505') return res.status(409).json({status:'error',message:'Un index est déjà validé pour ce compteur et cette période.'}); console.error('validerIndexFacturationMensuelle',e); return res.status(500).json({status:'error',message:'Échec de validation de l’index mensuel.'}); }
  finally { client.release(); }
}

async function initialiserIndexFacturation(req, res) {
  const compteurId=idPositif(req.body?.compteur_id), releveId=idPositif(req.body?.releve_id), mois=req.body?.periode;
  if(!compteurId || !releveId || !moisValide(mois)) return res.status(400).json({status:'error',message:'Compteur, relevé de référence et période AAAA-MM obligatoires.'});
  const periode=`${mois}-01`, client=await pool.connect();
  try {
    await client.query('BEGIN');
    const rr=await client.query(`SELECT id,compteur_id,nouvel_index,date_releve::text AS date_releve FROM releves WHERE id=$1 AND compteur_id=$2 FOR UPDATE`,[releveId,compteurId]);
    const r=rr.rows[0];
    if(!r || r.nouvel_index===null || !Number.isFinite(Number(r.nouvel_index)) || Number(r.nouvel_index)<0){await client.query('ROLLBACK');return res.status(404).json({status:'error',message:'Relevé de référence réel introuvable ou index invalide.'});}
    const date=String(r.date_releve).slice(0,10), next=new Date(Date.UTC(Number(mois.slice(0,4)),Number(mois.slice(5,7)),1)).toISOString().slice(0,10);
    if(date<periode || date>=next){await client.query('ROLLBACK');return res.status(400).json({status:'error',message:'Le relevé de référence doit appartenir au mois choisi.'});}
    const exists=await client.query(`SELECT id FROM index_facturation_mensuelle WHERE compteur_id=$1 LIMIT 1 FOR UPDATE`,[compteurId]);
    if(exists.rows.length){await client.query('ROLLBACK');return res.status(409).json({status:'error',message:'Une référence de facturation existe déjà pour ce compteur.'});}
    const value=Number(r.nouvel_index);
    const ins=await client.query(`INSERT INTO index_facturation_mensuelle(compteur_id,periode,releve_id,index_precedent,date_index_precedent,index_final,date_index_final,consommation,valide_par)
      VALUES($1,$2::date,$3,$4,$5::date,$4,$5::date,0,$6) RETURNING *`,[compteurId,periode,releveId,value,date,req.user.id]);
    await client.query('COMMIT');
    await logAudit({actorId:req.user.id,actorRole:req.user.role,action:'INDEX_FACTURATION_REFERENCE_INITIALISE',resourceType:'index_facturation_mensuelle',resourceId:ins.rows[0].id,details:{compteur_id:compteurId,periode:mois,releve_id:releveId,index:value}});
    return res.status(201).json({status:'success',message:'Index de référence initialisé à partir du relevé réel contrôlé.',data:ins.rows[0]});
  } catch(e){await client.query('ROLLBACK').catch(()=>{});if(e.code==='23505')return res.status(409).json({status:'error',message:'Cette période possède déjà une référence.'});console.error('initialiserIndexFacturation',e);return res.status(500).json({status:'error',message:'Échec de l’initialisation de la référence.'});}
  finally{client.release();}
}

module.exports={getIndexFacturationMensuelle,validerIndexFacturationMensuelle,initialiserIndexFacturation};
