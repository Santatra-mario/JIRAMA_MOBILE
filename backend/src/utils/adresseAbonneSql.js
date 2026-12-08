/* =========================================================
   ADRESSE D'AFFICHAGE D'UN ABONNÉ
   ---------------------------------------------------------
   Source unique de vérité pour toute l'application : les
   colonnes réellement enregistrées sur la fiche abonné.

   Ordre d'affichage :
     1. Adresse / numéro de lot (colonne `adresse`)
     2. Rue (si différente de l'adresse)
     3. Quartier / secteur
     4. Fokontany
     5. Commune
     6. District (nom réel, via district_id)
     7. Région
     8. Repère

   Règles :
     - aucun élément inventé : un champ vide est simplement omis ;
     - le quartier et le fokontany restent deux informations
       distinctes, même lorsqu'ils portent le même nom ;
     - l'adresse brute n'est pas répétée lorsqu'elle est identique
       au quartier, au fokontany ou à la commune ;
     - aucun `NULL`, `undefined` ni identifiant numérique n'est
       affiché ; le résultat vaut NULL si tout est vide.
========================================================= */

function adresseAbonneSql(alias = 'a') {
  const a = alias;
  const nonVide = (colonne) => `NULLIF(BTRIM(${a}.${colonne}), '')`;
  const district = `(SELECT BTRIM(d.nom) FROM districts d WHERE d.id = ${a}.district_id)`;

  return `NULLIF(BTRIM(CONCAT_WS(', ',
    CASE
      WHEN ${nonVide('adresse')} IS NULL THEN NULL
      WHEN LOWER(BTRIM(${a}.adresse)) IN (
        LOWER(COALESCE(${nonVide('quartier')}, '~')),
        LOWER(COALESCE(${nonVide('fokontany')}, '~')),
        LOWER(COALESCE(${nonVide('commune')}, '~'))
      ) THEN NULL
      ELSE BTRIM(${a}.adresse)
    END,
    CASE
      WHEN ${nonVide('rue')} IS NULL THEN NULL
      WHEN LOWER(BTRIM(${a}.rue)) = LOWER(COALESCE(${nonVide('adresse')}, '~')) THEN NULL
      ELSE 'Rue ' || BTRIM(${a}.rue)
    END,
    CASE WHEN ${nonVide('quartier')} IS NOT NULL THEN 'Quartier ' || BTRIM(${a}.quartier) END,
    CASE WHEN ${nonVide('fokontany')} IS NOT NULL THEN 'Fokontany ' || BTRIM(${a}.fokontany) END,
    CASE WHEN ${nonVide('commune')} IS NOT NULL THEN 'Commune ' || BTRIM(${a}.commune) END,
    CASE WHEN NULLIF(${district}, '') IS NOT NULL THEN 'District ' || ${district} END,
    CASE WHEN ${nonVide('region')} IS NOT NULL THEN 'Région ' || BTRIM(${a}.region) END,
    CASE WHEN ${nonVide('repere')} IS NOT NULL THEN 'Repère : ' || BTRIM(${a}.repere) END
  )), '')`;
}

module.exports = { adresseAbonneSql };
