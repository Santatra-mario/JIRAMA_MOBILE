import { useEffect, useState } from 'react';
import { AlertCircle, Home, Loader2, RefreshCw } from 'lucide-react';

import axiosClient from '../../../api/axiosClient.js';

/* =========================================================
   ADRESSE ET LOCALISATION ADMINISTRATIVE
   ---------------------------------------------------------
   Cascade : Région → District → Commune → Fokontany.

   Les listes viennent du référentiel PostgreSQL via :
     GET /api/regions
     GET /api/districts?regionId=...
     GET /api/communes?districtId=...
     GET /api/fokontany?communeId=...

   Le district n'est pas stocké dans la table `abonnes` : ses
   identifiant et libellé servent uniquement à filtrer les
   communes. La région, la commune et le fokontany sont
   enregistrés par identifiant et par libellé officiel.
========================================================= */

function identifiant(valeur) {
  const nombre = Number(valeur);
  return Number.isInteger(nombre) && nombre > 0 ? nombre : null;
}

function messageErreur(error) {
  return (
    error?.response?.data?.message ||
    'Impossible de charger le référentiel géographique. Vérifiez votre connexion au serveur.'
  );
}

export default function AdresseAbonne({ form, onChange, disabled = false }) {
  const [regions, setRegions] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [communes, setCommunes] = useState([]);
  const [fokontanys, setFokontanys] = useState([]);

  const [chargement, setChargement] = useState({
    regions: false,
    districts: false,
    communes: false,
    fokontany: false,
  });
  const [erreur, setErreur] = useState('');
  const [version, setVersion] = useState(0);

  const regionId = identifiant(form.region_id);
  const districtId = identifiant(form.district_id);
  const communeId = identifiant(form.commune_id);

  const emettre = (name, value) => onChange?.({ target: { name, value } });

  const majChargement = (cle, valeur) =>
    setChargement((precedent) => ({ ...precedent, [cle]: valeur }));

  /* ---------------- Régions ---------------- */
  useEffect(() => {
    let annule = false;
    setErreur('');
    majChargement('regions', true);

    axiosClient
      .get('/regions')
      .then(({ data }) => {
        if (!annule) setRegions(data.regions || []);
      })
      .catch((error) => {
        if (!annule) setErreur(messageErreur(error));
      })
      .finally(() => {
        if (!annule) majChargement('regions', false);
      });

    return () => {
      annule = true;
    };
  }, [version]);

  /* ---------------- Districts ---------------- */
  useEffect(() => {
    if (!regionId) {
      setDistricts([]);
      return undefined;
    }

    let annule = false;
    majChargement('districts', true);
    setErreur('');

    axiosClient
      .get('/districts', { params: { regionId } })
      .then(({ data }) => {
        if (!annule) setDistricts(data.districts || []);
      })
      .catch((error) => {
        if (!annule) {
          setDistricts([]);
          setErreur(messageErreur(error));
        }
      })
      .finally(() => {
        if (!annule) majChargement('districts', false);
      });

    return () => {
      annule = true;
    };
  }, [regionId, version]);

  /* ---------------- Communes ---------------- */
  useEffect(() => {
    if (!districtId) {
      setCommunes([]);
      return undefined;
    }

    let annule = false;
    majChargement('communes', true);
    setErreur('');

    axiosClient
      .get('/communes', { params: { districtId } })
      .then(({ data }) => {
        if (!annule) setCommunes(data.communes || []);
      })
      .catch((error) => {
        if (!annule) {
          setCommunes([]);
          setErreur(messageErreur(error));
        }
      })
      .finally(() => {
        if (!annule) majChargement('communes', false);
      });

    return () => {
      annule = true;
    };
  }, [districtId, version]);

  /* ---------------- Fokontany ---------------- */
  useEffect(() => {
    if (!communeId) {
      setFokontanys([]);
      return undefined;
    }

    let annule = false;
    majChargement('fokontany', true);
    setErreur('');

    axiosClient
      .get('/fokontany', { params: { communeId } })
      .then(({ data }) => {
        if (!annule) setFokontanys(data.fokontany || []);
      })
      .catch((error) => {
        if (!annule) {
          setFokontanys([]);
          setErreur(messageErreur(error));
        }
      })
      .finally(() => {
        if (!annule) majChargement('fokontany', false);
      });

    return () => {
      annule = true;
    };
  }, [communeId, version]);

  /* ---------------- Compatibilité des anciennes valeurs ---------------- */
  useEffect(() => {
    if (form.region_id || regions.length === 0) return;
    const texte = String(form.region || '').trim().toLowerCase();
    if (!texte) return;
    const trouvee = regions.find((r) => r.nom.toLowerCase() === texte);
    if (trouvee) emettre('region_id', trouvee.id);
  }, [regions, form.region_id, form.region]);

  useEffect(() => {
    if (form.commune_id || communes.length === 0) return;
    const texte = String(form.commune || '').trim().toLowerCase();
    if (!texte) return;
    const trouvee = communes.find((c) => c.nom.toLowerCase() === texte);
    if (trouvee) emettre('commune_id', trouvee.id);
  }, [communes, form.commune_id, form.commune]);

  useEffect(() => {
    if (form.fokontany_id || fokontanys.length === 0) return;
    const texte = String(form.fokontany || '').trim().toLowerCase();
    if (!texte) return;
    const trouve = fokontanys.find((f) => f.nom.toLowerCase() === texte);
    if (trouve) emettre('fokontany_id', trouve.id);
  }, [fokontanys, form.fokontany_id, form.fokontany]);

  /* ---------------- Changements ---------------- */
  const changerRegion = (event) => {
    const id = identifiant(event.target.value);
    const region = regions.find((item) => item.id === id);

    emettre('region_id', id || '');
    emettre('region', region?.nom || '');
    emettre('district_id', '');
    emettre('district', '');
    emettre('commune_id', '');
    emettre('commune', '');
    emettre('fokontany_id', '');
    emettre('fokontany', '');
  };

  const changerDistrict = (event) => {
    const id = identifiant(event.target.value);
    const district = districts.find((item) => item.id === id);

    emettre('district_id', id || '');
    emettre('district', district?.nom || '');
    emettre('commune_id', '');
    emettre('commune', '');
    emettre('fokontany_id', '');
    emettre('fokontany', '');
  };

  const changerCommune = (event) => {
    const id = identifiant(event.target.value);
    const commune = communes.find((item) => item.id === id);

    emettre('commune_id', id || '');
    emettre('commune', commune?.nom || '');
    emettre('fokontany_id', '');
    emettre('fokontany', '');
  };

  const changerFokontany = (event) => {
    const id = identifiant(event.target.value);
    const fokontany = fokontanys.find((item) => item.id === id);

    emettre('fokontany_id', id || '');
    emettre('fokontany', fokontany?.nom || '');
  };

  const reessayer = () => {
    setErreur('');
    setVersion((v) => v + 1);
  };

  const districtDesactive = disabled || !regionId;
  const communeDesactivee = disabled || !districtId;
  const fokontanyDesactive = disabled || !communeId;

  return (
    <section
      className="sm:col-span-2 space-y-3 rounded-lg border border-jr-bordure bg-jr-eau-pale/30 p-4"
      aria-busy={Object.values(chargement).some(Boolean)}
    >
      <div>
        <h3 className="flex items-center gap-2 text-sm font-semibold text-jr-titre">
          <Home size={16} aria-hidden="true" />
          Adresse et localisation administrative
        </h3>
        <p className="mt-1 max-w-2xl text-xs text-jr-doux">
          Choisissez la région, le district, la commune puis le fokontany.
          Chaque liste dépend de la sélection précédente.
        </p>
      </div>

      {erreur && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-md border border-jr-err-bordure bg-jr-err-pale p-3 text-sm text-jr-err sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="flex items-start gap-2">
            <AlertCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            {erreur}
          </span>
          <button
            type="button"
            onClick={reessayer}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-jr-err-bordure px-2.5 py-1.5 text-xs font-semibold"
          >
            <RefreshCw size={13} aria-hidden="true" />
            Réessayer
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="champ-region" className="mb-1.5 block text-xs font-medium text-jr-doux">
            Région <span aria-hidden="true">*</span>
          </label>
          <select
            id="champ-region"
            name="region_id"
            value={regionId || ''}
            onChange={changerRegion}
            disabled={disabled || chargement.regions}
            required
            className="jr-field w-full rounded-md border px-3 py-2.5 text-sm"
          >
            <option value="">
              {chargement.regions ? 'Chargement des régions…' : 'Sélectionner une région'}
            </option>
            {regions.map((region) => (
              <option key={region.id} value={region.id}>{region.nom}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="champ-district" className="mb-1.5 block text-xs font-medium text-jr-doux">
            District <span aria-hidden="true">*</span>
          </label>
          <select
            id="champ-district"
            name="district_id"
            value={districtId || ''}
            onChange={changerDistrict}
            disabled={districtDesactive || chargement.districts}
            required
            className="jr-field w-full rounded-md border px-3 py-2.5 text-sm"
          >
            <option value="">
              {!regionId
                ? "Sélectionnez d'abord une région"
                : chargement.districts
                ? 'Chargement des districts…'
                : districts.length
                ? 'Sélectionner un district'
                : 'Aucun district référencé pour cette région'}
            </option>
            {districts.map((district) => (
              <option key={district.id} value={district.id}>{district.nom}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="champ-commune" className="mb-1.5 block text-xs font-medium text-jr-doux">
            Ville / commune <span aria-hidden="true">*</span>
          </label>
          <select
            id="champ-commune"
            name="commune_id"
            value={communeId || ''}
            onChange={changerCommune}
            disabled={communeDesactivee || chargement.communes}
            required
            className="jr-field w-full rounded-md border px-3 py-2.5 text-sm"
          >
            <option value="">
              {!districtId
                ? "Sélectionnez d'abord un district"
                : chargement.communes
                ? 'Chargement des communes…'
                : communes.length
                ? 'Sélectionner une commune'
                : 'Aucune commune référencée pour ce district'}
            </option>
            {communes.map((commune) => (
              <option key={commune.id} value={commune.id}>{commune.nom}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="champ-fokontany" className="mb-1.5 block text-xs font-medium text-jr-doux">
            Fokontany <span aria-hidden="true">*</span>
          </label>
          <select
            id="champ-fokontany"
            name="fokontany_id"
            value={identifiant(form.fokontany_id) || ''}
            onChange={changerFokontany}
            disabled={fokontanyDesactive || chargement.fokontany}
            required
            className="jr-field w-full rounded-md border px-3 py-2.5 text-sm"
          >
            <option value="">
              {!communeId
                ? "Sélectionnez d'abord une commune"
                : chargement.fokontany
                ? 'Chargement des fokontany…'
                : fokontanys.length
                ? 'Sélectionner un fokontany'
                : 'Aucun fokontany référencé pour cette commune'}
            </option>
            {fokontanys.map((fokontany) => (
              <option key={fokontany.id} value={fokontany.id}>{fokontany.nom}</option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="champ-quartier" className="mb-1.5 block text-xs font-medium text-jr-doux">
            Quartier / Secteur
          </label>
          <input
            id="champ-quartier"
            name="quartier"
            value={form.quartier || ''}
            onChange={onChange}
            disabled={disabled}
            maxLength={160}
            autoComplete="address-level3"
            placeholder="Quartier, secteur, village ou lieu-dit (facultatif)"
            className="jr-field w-full rounded-md border px-3 py-2.5 text-sm"
          />
          <p className="mt-1 text-xs text-jr-faible">
            Le quartier précise la localisation ; il ne remplace pas le fokontany.
          </p>
        </div>
      </div>

      {form.fokontany && !identifiant(form.fokontany_id) && communeId && !chargement.fokontany && (
        <p className="text-xs text-jr-faible">
          Ancienne valeur enregistrée : « {form.fokontany} ». Elle n’existe pas dans le
          référentiel actuel ; sélectionnez le fokontany officiel pour enregistrer.
        </p>
      )}

      {Object.values(chargement).some(Boolean) && (
        <p className="flex items-center gap-1.5 text-xs text-jr-faible" role="status">
          <Loader2 size={13} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          Chargement du référentiel géographique…
        </p>
      )}
    </section>
  );
}
