/* =========================================================
   RÉFÉRENTIEL GÉOGRAPHIQUE — JIRAMA
   ---------------------------------------------------------
   Ce fichier ne contient aucune donnée d'abonné : uniquement
   la hiérarchie administrative utilisée par les listes
   déroulantes du formulaire d'abonné.

   Hiérarchie : Région → District → Commune → Fokontany.

   Sources :
   - Districts et communes du Vakinankaratra fournis pour le
     projet (Antsirabe I : 1 commune ; Antsirabe II : 20 communes).
   - Fokontany de la Commune Urbaine d'Antsirabe : liste officielle
     des 60 fokontany (décret de classement des communes).
   - Les fokontany des communes rurales d'Antsirabe II ne sont pas
     renseignés ici : le projet ne contient pas ce référentiel.
     La liste reste vide et l'interface l'indique clairement ;
     il suffit de compléter le tableau ci-dessous avec la liste
     administrative validée, sans modifier le reste du code.
========================================================= */

export const REGIONS = ['Vakinankaratra'];

export const DISTRICTS_PAR_REGION = {
  Vakinankaratra: ['Antsirabe I', 'Antsirabe II'],
};

export const COMMUNES_PAR_DISTRICT = {
  'Antsirabe I': ["Commune Urbaine d'Antsirabe"],
  'Antsirabe II': [
    'Antsoatany',
    'Alatsinainy Ibity',
    'Sahanivotry Manandona',
    'Ambatomena',
    'Tsarahonenana Sahanivotry',
    'Manandona',
    'Soanindrariny',
    'Antanambao',
    'Mandrosohasina',
    'Ambohitsimanova',
    'Ambohimiarivo',
    'Ambohidranandriana',
    'Andranomanelatra',
    'Vinaninkarena',
    'Antanimandry',
    'Alakamisy',
    'Belazao',
    'Ambano',
    'Ambohibary',
    'Mangarano',
  ],
};

export const FOKONTANY_PAR_COMMUNE = {
  "Commune Urbaine d'Antsirabe": [
    'Ambalakisoa Bemasoandro',
    'Ambalavato 401',
    'Ambalavato 601',
    'Ambalavato Sud',
    'Ambilombe',
    'Ambohidava',
    'Ambohidravaka',
    'Ambohijafy Nord',
    'Ambohimanambola',
    'Ambohimanarivo',
    'Ambohimanga',
    'Ambohimena Nord',
    'Ambohimena Sud',
    'Ambohipeno',
    'Ambohitsarabe',
    'Ambohitsokina',
    'Amboronomby',
    'Ampanataovana',
    'Ampatana',
    'Andafiatsimo Star',
    'Andraikiba',
    'Andrangy',
    "Andrefan'ivohitra",
    'Androvakely',
    'Antanamanjaka',
    'Antanambao Est Ivohitra',
    'Antanety',
    'Antsanga',
    'Antsenakely',
    'Antsirabe Afovoany Atsinanana',
    'Antsirabe Avaratra',
    'Antsongo',
    'Atsimotsena',
    'Avarabohitra',
    'Avaratsena',
    'Befaritra',
    'Fananana Ambositrakely',
    'Fiadanana',
    'Fitomilasy-Bevokatra',
    'Ivory',
    'Mahafaly',
    'Mahatsinjo',
    'Mahazina',
    'Mahazoarivo Nord',
    'Mahazoarivo Sud',
    'Mandriankeniheny',
    'Manodidina ny Gara',
    'Marodinta',
    'Miaramasoandro',
    'Saharoaloha',
    'Sahatsiho',
    'Soamalaza',
    'Tomboarivo',
    'Tsarafara Andranobe',
    'Tsiafahy',
    'Tsinjorano',
    'Tsivatrinikamo',
    'Verezambola',
    'Vohijanahary',
    'Vohitrarivo',
  ],
};

export function districtsDeRegion(region) {
  return DISTRICTS_PAR_REGION[String(region || '').trim()] || [];
}

export function communesDeDistrict(district) {
  return COMMUNES_PAR_DISTRICT[String(district || '').trim()] || [];
}

export function fokontanyDeCommune(commune) {
  return FOKONTANY_PAR_COMMUNE[String(commune || '').trim()] || [];
}

/* Retrouve le district d'une commune enregistrée (pré-sélection en
   modification). Retourne '' si la commune n'est pas référencée. */
export function districtDeCommune(commune) {
  const cible = String(commune || '').trim().toLowerCase();
  if (!cible) return '';
  for (const [district, communes] of Object.entries(COMMUNES_PAR_DISTRICT)) {
    if (communes.some((nom) => nom.toLowerCase() === cible)) return district;
  }
  return '';
}
