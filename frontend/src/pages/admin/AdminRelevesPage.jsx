import {
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  useNavigate,
} from 'react-router-dom';

import {
  ArrowLeft,
  CalendarDays,
  ClipboardList,
  Droplets,
  Eye,
  Gauge,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  TriangleAlert,
  UserRound,
  X,
  Zap,
} from 'lucide-react';

import axiosClient from '../../api/axiosClient.js';
import Sidebar from '../../components/admin/Sidebar.jsx';
import Header from '../../components/admin/Header.jsx';
import AdminShell from '../../components/admin/AdminShell.jsx';

/* =========================================================
   UTILITAIRES D'AFFICHAGE
========================================================= */

function formatDate(value) {
  if (!value) {
    return '—';
  }

  const date = new Date(
    `${String(value).slice(0, 10)}T00:00:00`
  );

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleDateString('fr-FR');
}

function formatDateTime(value) {
  if (!value) {
    return '—';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatNumber(value) {
  if (value === null || value === undefined || value === '') {
    return '—';
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    return '—';
  }

  return number.toLocaleString('fr-FR', {
    maximumFractionDigits: 2,
  });
}

function nomAbonne(releve) {
  const nom = `${releve.abonne_prenom || ''} ${
    releve.abonne_nom || ''
  }`.trim();

  return nom || '—';
}

function normaliserType(type) {
  return String(type || '').trim().toUpperCase();
}

function libelleType(type) {
  return normaliserType(type) === 'EAU'
    ? 'Eau'
    : 'Électricité';
}

function libelleTypeReleve(value) {
  if (!value) {
    return '—';
  }

  if (String(value).toUpperCase() === 'INITIAL') {
    return 'Relevé initial';
  }

  return String(value);
}

function libelleStatutAnomalie(value) {
  const libelles = {
    NOUVELLE: 'Nouvelle',
    EN_COURS: 'En cours',
    VERIFIEE: 'Vérifiée',
    RESOLUE: 'Résolue',
    TRAITEE: 'Traitée',
    REFUSEE: 'Refusée',
  };

  return libelles[value] || value || '—';
}

function libelleNiveau(value) {
  const libelles = {
    ATTENTION: 'Attention',
    SUSPECTE: 'Suspecte',
    CRITIQUE: 'Critique',
  };

  return libelles[value] || value || '—';
}

function classesNiveau(niveau) {
  if (niveau === 'CRITIQUE') {
    return 'border-[var(--jr-err-bordure)] bg-[var(--jr-err-pale)] text-jr-err';
  }

  if (niveau === 'SUSPECTE') {
    return 'border-[var(--jr-elec)] bg-[var(--jr-elec-pale)] text-jr-attention';
  }

  return 'border-jr-bordure bg-jr-eau-pale text-jr-lien';
}

const STYLE_TYPE = {
  EAU: {
    libelle: 'Eau',
    icone: Droplets,
    classes:
      'border-[var(--jr-eau-clair)] bg-[var(--jr-eau-pale)] text-jr-lien',
  },
  ELECTRICITE: {
    libelle: 'Électricité',
    icone: Zap,
    classes:
      'border-[var(--jr-elec)] bg-[var(--jr-elec-pale)] text-jr-attention',
  },
};

function styleType(type) {
  return normaliserType(type) === 'EAU'
    ? STYLE_TYPE.EAU
    : STYLE_TYPE.ELECTRICITE;
}

/* =========================================================
   PETITS COMPOSANTS
========================================================= */

function Info({ label, value }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-jr-faible">
        {label}
      </p>
      <p className="mt-0.5 break-words text-sm font-medium text-jr-texte">
        {value || '—'}
      </p>
    </div>
  );
}

function BadgeType({ type }) {
  const style = styleType(type);
  const Icone = style.icone;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-semibold ${style.classes}`}
    >
      <Icone size={13} aria-hidden="true" />
      {style.libelle}
    </span>
  );
}

/* =========================================================
   PAGE
========================================================= */

function AdminRelevesPage() {
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [releves, setReleves] = useState([]);
  const [anomalies, setAnomalies] = useState([]);
  const [anomaliesIndisponibles, setAnomaliesIndisponibles] =
    useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [recherche, setRecherche] = useState('');
  const [dateDebut, setDateDebut] = useState('');
  const [dateFin, setDateFin] = useState('');
  const [type, setType] = useState('');
  const [agent, setAgent] = useState('');

  const [detail, setDetail] = useState(null);

  /* =======================================================
     UTILISATEUR
  ======================================================= */

  useEffect(() => {
    const storedUser = localStorage.getItem('user');

    if (!storedUser) {
      navigate('/', { replace: true });
      return;
    }

    try {
      const parsed = JSON.parse(storedUser);
      const role = String(parsed?.role || '')
        .trim()
        .toUpperCase();

      if (role !== 'ADMINISTRATEUR') {
        navigate('/', { replace: true });
        return;
      }

      setUser(parsed);
    } catch {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      navigate('/', { replace: true });
    }
  }, [navigate]);

  /* =======================================================
     CHARGEMENT DES DONNÉES RÉELLES
  ======================================================= */

  const charger = async () => {
    try {
      setLoading(true);
      setError('');

      const reponseReleves = await axiosClient.get('/releves');

      const listeReleves = reponseReleves.data?.releves || [];
      setReleves(Array.isArray(listeReleves) ? listeReleves : []);

      /*
       * Les anomalies sont un complément d'information : si l'API
       * échoue, la consultation des relevés reste disponible.
       */
      try {
        const reponseAnomalies = await axiosClient.get('/anomalies', {
          params: { limite: 1000 },
        });

        const listeAnomalies = reponseAnomalies.data?.anomalies || [];
        setAnomalies(Array.isArray(listeAnomalies) ? listeAnomalies : []);
        setAnomaliesIndisponibles(false);
      } catch (anomalieError) {
        if (
          anomalieError.response?.status === 401 ||
          anomalieError.response?.status === 403
        ) {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          navigate('/', { replace: true });
          return;
        }

        console.warn(
          'Anomalies indisponibles pour la consultation des relevés :',
          anomalieError?.response?.data?.message || anomalieError.message
        );

        setAnomalies([]);
        setAnomaliesIndisponibles(true);
      }
    } catch (err) {
      if (
        err.response?.status === 401 ||
        err.response?.status === 403
      ) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        navigate('/', { replace: true });
        return;
      }

      setError(
        err.response?.data?.message ||
          'Impossible de charger les relevés.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) {
      return;
    }

    charger();
  }, [user]);

  /* =======================================================
     ANOMALIES PAR RELEVÉ
  ======================================================= */

  const anomaliesParReleve = useMemo(() => {
    const map = new Map();

    anomalies.forEach((anomalie) => {
      const id = Number(anomalie.releve_id);

      if (!Number.isInteger(id)) {
        return;
      }

      if (!map.has(id)) {
        map.set(id, []);
      }

      map.get(id).push(anomalie);
    });

    return map;
  }, [anomalies]);

  /* =======================================================
     FILTRES
  ======================================================= */

  const agents = useMemo(() => {
    const valeurs = new Set();

    releves.forEach((releve) => {
      const nom = String(releve.saisie_par || '').trim();

      if (nom) {
        valeurs.add(nom);
      }
    });

    return [...valeurs].sort((a, b) =>
      a.localeCompare(b, 'fr', { sensitivity: 'base' })
    );
  }, [releves]);

  const filtresActifs = Boolean(
    recherche || dateDebut || dateFin || type || agent
  );

  const periodeInvalide = Boolean(
    dateDebut && dateFin && dateDebut > dateFin
  );

  const relevesFiltres = useMemo(() => {
    const requete = recherche.trim().toLowerCase();

    return releves.filter((releve) => {
      const nom = `${releve.abonne_prenom || ''} ${
        releve.abonne_nom || ''
      }`
        .trim()
        .toLowerCase();

      const correspondRecherche =
        !requete ||
        [
          nom,
          releve.numero_abonne,
          releve.numero_compteur,
        ].some((valeur) =>
          String(valeur || '')
            .toLowerCase()
            .includes(requete)
        );

      if (!correspondRecherche) {
        return false;
      }

      const jour = String(releve.date_releve || '').slice(0, 10);

      if (dateDebut && jour < dateDebut) {
        return false;
      }

      if (dateFin && jour > dateFin) {
        return false;
      }

      if (type && normaliserType(releve.type_compteur) !== type) {
        return false;
      }

      if (agent && releve.saisie_par !== agent) {
        return false;
      }

      return true;
    });
  }, [releves, recherche, dateDebut, dateFin, type, agent]);

  function reinitialiserFiltres() {
    setRecherche('');
    setDateDebut('');
    setDateFin('');
    setType('');
    setAgent('');
  }

  /* =======================================================
     DÉCONNEXION
  ======================================================= */

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/', { replace: true });
  };

  /* =======================================================
     FERMETURE DU DÉTAIL AU CLAVIER
  ======================================================= */

  useEffect(() => {
    if (!detail) {
      return undefined;
    }

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setDetail(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detail]);

  if (!user) {
    return (
      <AdminShell intensite="calme">
        <div className="flex min-h-screen items-center justify-center p-4">
          <div className="jr-verre flex items-center gap-3 rounded-lg border border-jr-bordure px-6 py-5 text-sm text-jr-doux shadow-sm">
            <Loader2
              size={18}
              className="animate-spin text-jr-lien"
            />
            Chargement des relevés...
          </div>
        </div>
      </AdminShell>
    );
  }

  const anomaliesDuDetail = detail
    ? anomaliesParReleve.get(Number(detail.id)) || []
    : [];

  /* =======================================================
     RENDU
  ======================================================= */

  return (
    <AdminShell
      intensite="calme"
      className="selection:bg-[var(--jr-elec)] selection:text-[var(--jr-sur-elec)]"
    >
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activePath="/dashboard/admin/releves"
        onNavigate={navigate}
        onLogout={handleLogout}
        user={user}
      />

      <div className="lg:pl-72">
        <Header
          onOpenSidebar={() => setSidebarOpen(true)}
          onProfile={() => navigate('/dashboard/admin')}
          user={user}
        />

        <main className="p-4 sm:p-6 lg:p-8">
          {/* ===============================================
              EN-TÊTE
          =============================================== */}

          <div className="jr-entree mb-7 flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
            <div>
              <div className="flex items-center gap-2 text-sm text-jr-faible">
                <button
                  type="button"
                  onClick={() => navigate('/dashboard/admin')}
                  className="inline-flex items-center gap-1 font-medium text-jr-lien hover:text-jr-lien"
                >
                  <ArrowLeft size={15} />
                  Dashboard
                </button>

                <span>/</span>
                <span>Relevés</span>
              </div>

              <h1 className="mt-2 text-3xl font-semibold tracking-tight text-jr-titre sm:text-4xl">
                Consultation des relevés
              </h1>

              <p className="mt-1.5 max-w-2xl text-sm text-jr-doux">
                Vue globale en lecture seule de tous les relevés
                enregistrés sur la plateforme, quel que soit l’agent
                ou l’abonné concerné.
              </p>
            </div>

            <button
              type="button"
              onClick={charger}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-md border border-jr-bordure jr-verre px-4 py-2.5 text-sm font-semibold text-jr-doux shadow-sm hover:bg-[var(--jr-eau-pale)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                size={17}
                className={loading ? 'animate-spin' : ''}
              />
              Actualiser
            </button>
          </div>

          {/* ===============================================
              RECHERCHE ET FILTRES
          =============================================== */}

          <section className="jr-verre rounded-lg border border-jr-bordure p-4 shadow-sm sm:p-5">
            <div className="flex flex-col gap-4">
              <div className="relative">
                <Search
                  size={18}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-jr-faible"
                  aria-hidden="true"
                />

                <input
                  type="search"
                  value={recherche}
                  onChange={(event) => setRecherche(event.target.value)}
                  placeholder="Rechercher par nom d’abonné, référence abonné ou numéro de compteur"
                  aria-label="Rechercher un relevé"
                  className="w-full rounded-md border border-jr-bordure bg-transparent py-2.5 pl-10 pr-3 text-sm text-jr-texte placeholder:text-jr-faible focus:border-jr-eau focus:outline-none focus:ring-2 focus:ring-jr-eau/30"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <label className="block">
                  <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-jr-doux">
                    <CalendarDays size={14} aria-hidden="true" />
                    Date de début
                  </span>

                  <input
                    type="date"
                    value={dateDebut}
                    max={dateFin || undefined}
                    onChange={(event) => setDateDebut(event.target.value)}
                    className="w-full rounded-md border border-jr-bordure bg-transparent px-3 py-2 text-sm text-jr-texte focus:border-jr-eau focus:outline-none focus:ring-2 focus:ring-jr-eau/30"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-jr-doux">
                    <CalendarDays size={14} aria-hidden="true" />
                    Date de fin
                  </span>

                  <input
                    type="date"
                    value={dateFin}
                    min={dateDebut || undefined}
                    onChange={(event) => setDateFin(event.target.value)}
                    className="w-full rounded-md border border-jr-bordure bg-transparent px-3 py-2 text-sm text-jr-texte focus:border-jr-eau focus:outline-none focus:ring-2 focus:ring-jr-eau/30"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-jr-doux">
                    <Gauge size={14} aria-hidden="true" />
                    Type de consommation
                  </span>

                  <select
                    value={type}
                    onChange={(event) => setType(event.target.value)}
                    className="w-full rounded-md border border-jr-bordure bg-transparent px-3 py-2 text-sm text-jr-texte focus:border-jr-eau focus:outline-none focus:ring-2 focus:ring-jr-eau/30"
                  >
                    <option value="">Eau et électricité</option>
                    <option value="EAU">Eau</option>
                    <option value="ELECTRICITE">Électricité</option>
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-jr-doux">
                    <UserRound size={14} aria-hidden="true" />
                    Agent
                  </span>

                  <select
                    value={agent}
                    onChange={(event) => setAgent(event.target.value)}
                    className="w-full rounded-md border border-jr-bordure bg-transparent px-3 py-2 text-sm text-jr-texte focus:border-jr-eau focus:outline-none focus:ring-2 focus:ring-jr-eau/30"
                  >
                    <option value="">Tous les agents</option>

                    {agents.map((nomAgent) => (
                      <option key={nomAgent} value={nomAgent}>
                        {nomAgent}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-jr-faible">
                  {filtresActifs
                    ? `${relevesFiltres.length} relevé(s) affiché(s) sur ${releves.length}`
                    : `${releves.length} relevé(s) enregistré(s)`}
                  {anomaliesIndisponibles
                    ? ' — indicateur d’anomalie temporairement indisponible'
                    : ''}
                </p>

                <button
                  type="button"
                  onClick={reinitialiserFiltres}
                  disabled={!filtresActifs}
                  className="inline-flex items-center gap-2 rounded-md border border-jr-bordure px-3 py-2 text-xs font-semibold text-jr-doux transition hover:bg-jr-eau-pale disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RotateCcw size={14} />
                  Réinitialiser les filtres
                </button>
              </div>

              {periodeInvalide && (
                <p className="rounded-md border border-[var(--jr-err-bordure)] bg-[var(--jr-err-pale)] px-3 py-2 text-xs font-medium text-jr-err">
                  La date de début doit précéder la date de fin.
                </p>
              )}
            </div>
          </section>

          {/* ===============================================
              ERREUR
          =============================================== */}

          {error && (
            <div className="mt-5 flex flex-col gap-3 rounded-lg border border-[var(--jr-err-bordure)] bg-[var(--jr-err-pale)] px-4 py-3 text-sm text-jr-err sm:flex-row sm:items-center sm:justify-between">
              <span>{error}</span>

              <button
                type="button"
                onClick={charger}
                className="inline-flex shrink-0 items-center gap-2 rounded-md border border-current px-3 py-1.5 text-xs font-semibold"
              >
                <RefreshCw size={14} />
                Réessayer
              </button>
            </div>
          )}

          {/* ===============================================
              TABLEAU
          =============================================== */}

          <section className="mt-5 overflow-hidden rounded-lg border border-jr-bordure jr-verre shadow-sm">
            {loading ? (
              <div className="flex items-center justify-center gap-3 px-4 py-16 text-sm text-jr-doux">
                <Loader2
                  size={20}
                  className="animate-spin text-jr-lien"
                />
                Chargement des relevés...
              </div>
            ) : relevesFiltres.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
                <div className="rounded-full bg-jr-eau-pale p-3 text-jr-lien">
                  <ClipboardList size={26} aria-hidden="true" />
                </div>

                <p className="mt-3 text-sm font-semibold text-jr-texte">
                  {releves.length === 0
                    ? 'Aucun relevé enregistré'
                    : 'Aucun relevé ne correspond aux critères'}
                </p>

                <p className="mt-1 max-w-md text-xs text-jr-faible">
                  {releves.length === 0
                    ? 'Les relevés saisis par les agents apparaîtront ici.'
                    : 'Modifiez la recherche ou réinitialisez les filtres pour retrouver l’ensemble des relevés.'}
                </p>

                {filtresActifs && releves.length > 0 && (
                  <button
                    type="button"
                    onClick={reinitialiserFiltres}
                    className="mt-4 inline-flex items-center gap-2 rounded-md border border-jr-bordure px-3 py-2 text-xs font-semibold text-jr-doux hover:bg-jr-eau-pale"
                  >
                    <RotateCcw size={14} />
                    Réinitialiser les filtres
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-jr-eau-pale/60 text-left text-[11px] uppercase tracking-wider text-jr-faible">
                    <tr>
                      <th className="whitespace-nowrap px-4 py-3 font-semibold">
                        Référence
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 font-semibold">
                        Abonné
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 font-semibold">
                        Compteur
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 font-semibold">
                        Type
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-semibold">
                        Ancien index
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-semibold">
                        Nouvel index
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-semibold">
                        Consommation
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 font-semibold">
                        Date
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 font-semibold">
                        Agent
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 font-semibold">
                        Anomalie
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-semibold">
                        Détail
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-jr-bordure">
                    {relevesFiltres.map((releve) => {
                      const anomaliesReleve =
                        anomaliesParReleve.get(Number(releve.id)) || [];

                      return (
                        <tr
                          key={releve.id}
                          className="align-middle transition hover:bg-jr-eau-pale/40"
                        >
                          <td className="whitespace-nowrap px-4 py-3 font-semibold text-jr-texte">
                            #{releve.id}
                          </td>

                          <td className="px-4 py-3">
                            <p className="font-medium text-jr-texte">
                              {nomAbonne(releve)}
                            </p>
                            <p className="text-xs text-jr-faible">
                              {releve.numero_abonne || '—'}
                            </p>
                          </td>

                          <td className="whitespace-nowrap px-4 py-3 text-jr-doux">
                            {releve.numero_compteur || '—'}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3">
                            <BadgeType type={releve.type_compteur} />
                          </td>

                          <td className="whitespace-nowrap px-4 py-3 text-right text-jr-doux">
                            {formatNumber(releve.ancien_index)}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3 text-right text-jr-doux">
                            {formatNumber(releve.nouvel_index)}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-jr-texte">
                            {releve.consommation === null ||
                            releve.consommation === undefined
                              ? 'Non calculée'
                              : `${formatNumber(releve.consommation)} ${
                                  releve.unite || ''
                                }`}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3 text-jr-doux">
                            {formatDate(releve.date_releve)}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3 text-jr-doux">
                            {releve.saisie_par || '—'}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3">
                            {anomaliesReleve.length === 0 ? (
                              <span className="text-xs text-jr-faible">
                                Aucune
                              </span>
                            ) : (
                              <div className="space-y-1">
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-semibold ${classesNiveau(
                                    anomaliesReleve[0].niveau
                                  )}`}
                                >
                                  <TriangleAlert
                                    size={13}
                                    aria-hidden="true"
                                  />
                                  {anomaliesReleve.length > 1
                                    ? `${anomaliesReleve.length} anomalies`
                                    : 'Anomalie'}
                                </span>

                                <p className="text-[11px] text-jr-faible">
                                  {libelleStatutAnomalie(
                                    anomaliesReleve[0].statut
                                  )}
                                </p>
                              </div>
                            )}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setDetail(releve)}
                              aria-label={`Consulter le relevé #${releve.id}`}
                              className="inline-flex items-center gap-1.5 rounded-md border border-jr-bordure px-2.5 py-1.5 text-xs font-semibold text-jr-doux transition hover:bg-jr-eau-pale hover:text-jr-lien"
                            >
                              <Eye size={14} aria-hidden="true" />
                              Voir
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </main>
      </div>

      {/* ===================================================
          DÉTAIL DU RELEVÉ
      =================================================== */}

      {detail && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titre-detail-releve"
          onClick={() => setDetail(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl border border-jr-bordure bg-[var(--jr-surface)] shadow-xl sm:rounded-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-jr-bordure bg-[var(--jr-surface)] px-5 py-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-jr-lien">
                  Détail du relevé
                </p>

                <h2
                  id="titre-detail-releve"
                  className="mt-0.5 text-xl font-bold text-jr-titre"
                >
                  Référence #{detail.id}
                </h2>

                <p className="mt-0.5 text-xs text-jr-faible">
                  Relevé du {formatDate(detail.date_releve)} —{' '}
                  {libelleType(detail.type_compteur)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setDetail(null)}
                aria-label="Fermer le détail"
                className="rounded-lg p-2 text-jr-doux transition hover:bg-jr-eau-pale hover:text-jr-lien"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-6 px-5 py-5">
              {/* Abonné */}

              <section>
                <h3 className="mb-3 text-sm font-bold text-jr-texte">
                  Informations de l’abonné
                </h3>

                <div className="grid grid-cols-1 gap-4 rounded-lg border border-jr-bordure p-4 sm:grid-cols-2">
                  <Info label="Nom de l’abonné" value={nomAbonne(detail)} />
                  <Info
                    label="Référence abonné"
                    value={detail.numero_abonne}
                  />
                  <Info label="Adresse" value={detail.abonne_adresse} />
                  <Info
                    label="Identifiant abonné"
                    value={
                      detail.abonne_id != null
                        ? `#${detail.abonne_id}`
                        : null
                    }
                  />
                </div>
              </section>

              {/* Compteur */}

              <section>
                <h3 className="mb-3 text-sm font-bold text-jr-texte">
                  Informations du compteur
                </h3>

                <div className="grid grid-cols-1 gap-4 rounded-lg border border-jr-bordure p-4 sm:grid-cols-2">
                  <Info
                    label="Numéro du compteur"
                    value={detail.numero_compteur}
                  />
                  <Info
                    label="Type de compteur"
                    value={libelleType(detail.type_compteur)}
                  />
                  <Info
                    label="Date d’installation"
                    value={formatDate(detail.date_installation)}
                  />
                  <Info
                    label="Statut du compteur"
                    value={detail.statut_compteur}
                  />
                </div>
              </section>

              {/* Index */}

              <section>
                <h3 className="mb-3 text-sm font-bold text-jr-texte">
                  Index et consommation
                </h3>

                <div className="grid grid-cols-1 gap-4 rounded-lg border border-jr-bordure p-4 sm:grid-cols-2">
                  <Info
                    label="Ancien index"
                    value={formatNumber(detail.ancien_index)}
                  />
                  <Info
                    label="Nouvel index"
                    value={formatNumber(detail.nouvel_index)}
                  />
                  <Info
                    label="Date de l’ancien relevé"
                    value={formatDate(detail.date_ancien_releve)}
                  />
                  <Info
                    label="Date du nouvel index"
                    value={formatDate(detail.date_releve)}
                  />
                  <Info
                    label="Consommation calculée"
                    value={
                      detail.consommation === null ||
                      detail.consommation === undefined
                        ? 'Non calculée'
                        : `${formatNumber(detail.consommation)} ${
                            detail.unite || ''
                          }`
                    }
                  />
                  <Info
                    label="Type de relevé"
                    value={libelleTypeReleve(detail.type_releve)}
                  />
                  <Info
                    label="Agent ayant enregistré"
                    value={detail.saisie_par}
                  />
                  <Info
                    label="Unité"
                    value={detail.unite}
                  />
                </div>
              </section>

              {/* Observation */}

              <section>
                <h3 className="mb-3 text-sm font-bold text-jr-texte">
                  Observations
                </h3>

                <div className="rounded-lg border border-jr-bordure p-4">
                  <p className="whitespace-pre-wrap text-sm text-jr-doux">
                    {detail.observation || 'Aucune observation enregistrée.'}
                  </p>
                </div>
              </section>

              {/* Anomalies */}

              <section>
                <h3 className="mb-3 text-sm font-bold text-jr-texte">
                  Anomalie associée
                </h3>

                {anomaliesDuDetail.length === 0 ? (
                  <div className="rounded-lg border border-jr-bordure p-4 text-sm text-jr-doux">
                    {anomaliesIndisponibles
                      ? 'Les anomalies n’ont pas pu être chargées.'
                      : 'Aucune anomalie associée à ce relevé.'}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {anomaliesDuDetail.map((anomalie) => (
                      <div
                        key={anomalie.id}
                        className="rounded-lg border border-jr-bordure p-4"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-semibold ${classesNiveau(
                              anomalie.niveau
                            )}`}
                          >
                            <TriangleAlert
                              size={13}
                              aria-hidden="true"
                            />
                            {libelleNiveau(anomalie.niveau)}
                          </span>

                          <span className="text-xs font-semibold text-jr-doux">
                            {anomalie.type_anomalie || 'Anomalie'}
                          </span>

                          <span className="ml-auto text-xs text-jr-faible">
                            {libelleStatutAnomalie(anomalie.statut)}
                          </span>
                        </div>

                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <Info
                            label="Valeur détectée"
                            value={formatNumber(anomalie.valeur_detectee)}
                          />
                          <Info
                            label="Valeur de référence"
                            value={formatNumber(anomalie.valeur_reference)}
                          />
                          <Info
                            label="Variation"
                            value={
                              anomalie.variation === null ||
                              anomalie.variation === undefined
                                ? null
                                : `${formatNumber(anomalie.variation)} %`
                            }
                          />
                          <Info
                            label="Date de détection"
                            value={formatDateTime(anomalie.date_detection)}
                          />
                        </div>

                        {anomalie.commentaire && (
                          <p className="mt-3 whitespace-pre-wrap border-t border-jr-bordure pt-3 text-sm text-jr-doux">
                            {anomalie.commentaire}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            <div className="flex justify-end border-t border-jr-bordure px-5 py-4">
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="rounded-md border border-jr-bordure px-4 py-2 text-sm font-semibold text-jr-doux hover:bg-jr-eau-pale"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}

export default AdminRelevesPage;
