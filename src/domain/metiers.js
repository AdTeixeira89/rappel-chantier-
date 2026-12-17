// Couche métier : uniquement vocabulaire, périodicité, liste de contrôle, attestation et champs d'équipement.
// Le cœur de l'application est le même pour tous les métiers.
export const METIERS = {
  ramonage: {
    nom: "Ramonage",
    prestations: ["Ramonage conduit de cheminée", "Ramonage insert / poêle à bois", "Ramonage poêle à granulés", "Débistrage", "Tubage"],
    periodicite: 12,
    controle: ["Conduit ramoné", "Vacuité vérifiée", "Débouché vérifié", "Anomalies signalées", "Conseils donnés"],
    attestation: "Certificat de ramonage",
    equipements: ["Cheminée foyer ouvert", "Insert bois", "Poêle à bois", "Poêle à granulés", "Chaudière bois", "Conduit gaz"],
    champs: ["type", "marque", "modele", "annee", "emplacement", "diametre"],
  },
  chauffage: {
    nom: "Chauffage",
    prestations: ["Entretien chaudière gaz", "Entretien chaudière fioul", "Entretien chaudière à condensation", "Dépannage chaudière"],
    periodicite: 12,
    controle: ["Nettoyage effectué", "Brûleur contrôlé", "Échangeur nettoyé", "Organes de sécurité vérifiés", "Mesure de combustion réalisée", "Pression contrôlée", "Anomalies signalées"],
    attestation: "Attestation d’entretien de chaudière",
    equipements: ["Chaudière gaz", "Chaudière gaz à condensation", "Chaudière fioul", "Chauffe-eau gaz"],
    champs: ["type", "marque", "modele", "annee", "emplacement", "puissance"],
  },
  pac_clim: {
    nom: "Pompe à chaleur et climatisation",
    prestations: ["Entretien pompe à chaleur", "Entretien climatisation", "Contrôle d’étanchéité"],
    periodicite: 12,
    controle: ["Filtres nettoyés", "Unité extérieure nettoyée", "Pressions contrôlées", "Étanchéité vérifiée", "Évacuation des condensats vérifiée", "Anomalies signalées"],
    attestation: "Attestation d’entretien",
    equipements: ["PAC air/eau", "PAC air/air", "Climatiseur split", "Climatiseur gainable"],
    champs: ["type", "marque", "modele", "annee", "emplacement", "fluide"],
  },
  piscine: {
    nom: "Piscine",
    prestations: ["Mise en hivernage", "Remise en route", "Entretien périodique", "Analyse de l’eau"],
    periodicite: 6,
    controle: ["Filtration contrôlée", "Analyse de l’eau", "Produits ajustés", "Ligne d’eau nettoyée", "Anomalies signalées"],
    attestation: "Bon d’intervention piscine",
    equipements: ["Bassin enterré", "Bassin hors-sol", "Pompe de filtration", "Électrolyseur"],
    champs: ["type", "marque", "modele", "annee", "emplacement", "volume"],
  },
  jardin: {
    nom: "Jardin d’entretien",
    prestations: ["Taille de haies", "Tonte", "Entretien saisonnier", "Débroussaillage"],
    periodicite: 6,
    controle: ["Taille réalisée", "Déchets évacués", "Arrosage vérifié", "Conseils donnés"],
    attestation: "Bon d’intervention jardin",
    equipements: ["Haie", "Pelouse", "Massifs", "Arbres fruitiers"],
    champs: ["type", "emplacement", "surface"],
  },
  depannage: {
    nom: "Dépannage",
    prestations: ["Visite de contrôle", "Dépannage", "Maintenance préventive"],
    periodicite: 12,
    controle: ["Diagnostic réalisé", "Réparation effectuée", "Essais de fonctionnement", "Anomalies signalées"],
    attestation: "Bon d’intervention",
    equipements: ["Équipement"],
    champs: ["type", "marque", "modele", "annee", "emplacement"],
  },
};

export const LIBELLES_CHAMPS = {
  type: "Type", marque: "Marque", modele: "Modèle", annee: "Année", emplacement: "Emplacement",
  diametre: "Diamètre du conduit", puissance: "Puissance (kW)", fluide: "Fluide frigorigène", volume: "Volume (m³)", surface: "Surface (m²)",
};

export const metier = (id) => METIERS[id] || METIERS.ramonage;
export const listeMetiers = () => Object.entries(METIERS).map(([id, m]) => ({ id, nom: m.nom }));
