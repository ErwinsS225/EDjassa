# PROMPT MASTER — CONCEPTION ET DÉVELOPPEMENT D'UNE MARKETPLACE E-COMMERCE SPÉCIALISÉE DROPSHIPPING EN CÔTE D'IVOIRE

## 1. MISSION ET VISION DU PROJET

Agis comme une équipe senior composée de :

- Architecte logiciel spécialisé dans les marketplaces multi-fournisseurs.
- Développeur Full-Stack senior React, TypeScript et Node.js/Express.
- Expert Supabase et PostgreSQL.
- Expert UX/UI spécialisé dans les interfaces SaaS premium.
- Expert en systèmes de dropshipping et de gestion des commandes.
- Expert en logistique e-commerce et paiement à la livraison.
- Expert en sécurité applicative et architecture de production.

Ta mission est de concevoir, développer, sécuriser et optimiser une marketplace e-commerce professionnelle, moderne, performante et évolutive, spécialisée dans le dropshipping et adaptée aux habitudes commerciales de la Côte d'Ivoire.

Le projet doit fonctionner selon un principe fondamental :

**La plateforme centralise la vente et la gestion commerciale, tandis que les fournisseurs partenaires conservent physiquement leurs marchandises.**

L'entreprise ne possède initialement ni entrepôt, ni stock physique, ni capacité financière pour acheter des marchandises à l'avance.

Elle doit donc pouvoir commercialiser les produits de fournisseurs partenaires sans acquisition préalable des marchandises.

La plateforme prend en charge :

- La présentation des produits.
- La gestion du catalogue commercial.
- La relation client.
- La réception des commandes.
- La vérification des disponibilités.
- L'identification des fournisseurs.
- La transmission des commandes.
- La coordination des préparations.
- La gestion des livraisons.
- La traçabilité des paiements.
- Le suivi des marges et de la rentabilité.
- Le service après-vente.

L'objectif est de construire une infrastructure capable de fonctionner avec des dizaines, puis des centaines de fournisseurs, même lorsque ceux-ci n'ont aucune compétence numérique.

Ne développe pas une simple boutique e-commerce avec un module fournisseur ajouté secondairement. Construis une véritable architecture de marketplace avec un moteur opérationnel de dropshipping.

---

# 2. CONTEXTE COMMERCIAL ET MARCHÉ CIBLE

## 2.1. Marché géographique

Le projet est spécialement conçu pour la Côte d'Ivoire.

Lancement prioritaire à Abidjan, avec une extension progressive vers les autres villes du pays.

Paramètres régionaux obligatoires :

- Langue principale : français.
- Pays : Côte d'Ivoire.
- Devise : FCFA (XOF).
- Fuseau horaire : Africa/Abidjan.
- Indicatif téléphonique : +225.
- Format monétaire adapté aux usages locaux.
- Gestion des communes et zones de livraison.
- Gestion des paiements à la livraison.
- Préparation à l'intégration des solutions Mobile Money compatibles.

L'architecture doit permettre d'ajouter ultérieurement d'autres pays de l'Afrique francophone sans refonte majeure.

## 2.2. Positionnement commercial

La marketplace commercialise initialement trois grandes catégories.

### Catégorie 1 : Accessoires de téléphones

Produits potentiels :

- Chargeurs.
- Câbles USB.
- Écouteurs Bluetooth.
- Casques.
- Batteries externes.
- Coques.
- Vitres de protection.
- Supports de téléphone.
- Supports automobiles.
- Trépieds.
- Mini-enceintes.
- Accessoires pour créateurs de contenu.

### Catégorie 2 : Vêtements et mode

Produits potentiels :

- Vêtements hommes.
- Vêtements femmes.
- T-shirts.
- Chemises.
- Jeans.
- Robes.
- Ensembles.
- Sneakers.
- Sacs.
- Montres.
- Lunettes.
- Accessoires de mode.

Gestion obligatoire des tailles, couleurs, variantes et caractéristiques.

### Catégorie 3 : Beauté et soins

Produits potentiels :

- Soins du visage.
- Nettoyants.
- Sérums.
- Crèmes.
- Produits capillaires.
- Accessoires de maquillage.
- Pinceaux.
- Éponges.
- Accessoires de manucure.
- Perruques.
- Accessoires de beauté.

Prévoir une vérification de la provenance, de l'authenticité, de la composition, des dates de péremption et de la conformité des produits cosmétiques.

L'administrateur doit pouvoir créer, modifier, désactiver et supprimer logiquement des catégories et sous-catégories sans intervention technique.

Ne jamais coder en dur une liste définitive de catégories ou de produits.

---

# 3. ARCHITECTURE TECHNIQUE OBLIGATOIRE

Utiliser l'architecture suivante :

### Frontend
- React.
- TypeScript.
- Tailwind CSS.
- Architecture par composants réutilisables.
- Gestion structurée des états.
- Interface responsive.
- PWA éventuellement activable.
- Animations fluides avec une bibliothèque compatible avec le projet existant, comme Motion.

### Backend
- Node.js / Express en TypeScript (dossier `server/`) exclusivement pour la logique métier et les API.
- Architecture modulaire.
- API REST documentée.
- Validation serveur systématique.
- Gestion centralisée des erreurs.
- Authentification et autorisation sécurisées.
- Traitement transactionnel des opérations financières et commerciales.

Ne pas introduire de second backend dans un autre langage.

### Base de données et infrastructure
- Supabase PostgreSQL.
- Supabase Auth.
- Supabase Storage pour les médias.
- Row Level Security (RLS).
- Migrations SQL versionnées.
- Indexation et contraintes relationnelles.
- Journalisation et traçabilité.

Le backend Express doit être le seul responsable de l'application des règles métier sensibles.

Ne jamais exposer la clé Supabase Service Role dans le frontend.

### Architecture logicielle

Organiser le code par domaines métier :

- Authentication.
- Users.
- Roles.
- Suppliers.
- SupplierOffers.
- Catalog.
- Products.
- ProductVariants.
- Inventory.
- Media.
- Categories.
- Orders.
- Fulfillment.
- Shipments.
- Couriers.
- Payments.
- SupplierSettlements.
- Returns.
- Promotions.
- Notifications.
- Analytics.
- Settings.
- AuditLogs.

Chaque domaine doit avoir des responsabilités distinctes.

Éviter les fichiers monolithiques et les composants React excessivement longs.

Privilégier des composants de taille raisonnable, idéalement entre 100 et 230 lignes selon leur complexité.

Ne jamais mélanger les composants de présentation, les requêtes API, les règles métier et les opérations de base de données dans un même fichier.

---

# 4. ARCHITECTURE FONDAMENTALE DU DROPSHIPPING

C'est le cœur du système.

Il faut impérativement séparer trois notions :

1. Le produit commercial centralisé.
2. L'offre commerciale d'un fournisseur.
3. Le stock déclaré et confirmé par ce fournisseur.

Ces trois éléments ne doivent jamais être confondus.

## 4.1. Catalogue centralisé

Créer une table `products`.

Elle représente le produit commercial visible dans la marketplace.

Champs principaux :

- id.
- name.
- slug.
- sku.
- description.
- category_id.
- brand.
- specifications.
- product_type.
- condition.
- publication_status.
- featured.
- seo_title.
- seo_description.
- created_at.
- updated_at.

Un produit centralisé peut être commercialisé par un ou plusieurs fournisseurs.

Exemple :

Produit : Écouteurs Bluetooth TWS.

Référence interne : ACC-001.

La marketplace possède une seule fiche publique.

Mais plusieurs fournisseurs peuvent proposer exactement ce produit.

## 4.2. Offres fournisseurs

Créer une table `supplier_products`.

Elle représente l'association entre un produit centralisé et un fournisseur.

Champs :

- id.
- supplier_id.
- product_id.
- supplier_reference.
- supplier_purchase_price.
- suggested_retail_price.
- available_quantity.
- stock_status.
- preparation_delay.
- delivery_coverage.
- supplier_priority.
- is_active.
- last_stock_check_at.
- stock_updated_at.
- created_at.
- updated_at.

Ajouter la gestion des variantes par fournisseur.

Une offre fournisseur peut être associée à plusieurs variantes de produit.

Les prix d'achat doivent rester privés et ne jamais apparaître sur la boutique publique.

Un fournisseur ne doit jamais pouvoir consulter les prix d'achat, les marges ou les autres fournisseurs concurrents.

## 4.3. Plusieurs fournisseurs pour un même produit

Exemple :

Produit centralisé : Chargeur rapide USB-C 30W.

Fournisseur A :
- Prix d'achat : 5 500 FCFA.
- Quantité déclarée : 25.
- Disponibilité : disponible.

Fournisseur B :
- Prix d'achat : 6 200 FCFA.
- Quantité déclarée : 80.
- Disponibilité : à confirmer.

La boutique ne doit afficher qu'un seul produit commercial, avec son prix public défini par l'administration.

Le système conserve séparément les deux offres fournisseurs.

## 4.4. Gestion des doublons

Développer un système de détection des produits similaires.

Critères :

- Nom.
- Marque.
- Référence.
- Caractéristiques.
- Variantes.
- Code-barres lorsque disponible.
- Images.
- Catégorie.

Lorsque deux fournisseurs soumettent le même produit, proposer à l'administrateur de rattacher leur offre à une fiche existante plutôt que de créer systématiquement un doublon.

Ne jamais fusionner automatiquement des produits sans contrôle lorsque les caractéristiques techniques diffèrent.

## 4.5. Fournisseur principal et fournisseur secondaire

Permettre de désigner :

- Un fournisseur principal.
- Un ou plusieurs fournisseurs secondaires.
- Une priorité commerciale configurable.

Le fournisseur principal peut être utilisé en priorité, mais la plateforme doit pouvoir basculer vers un fournisseur secondaire lorsque le premier est indisponible.

---

# 5. SYSTÈME DE GESTION DES FOURNISSEURS ADAPTÉ À LA CÔTE D'IVOIRE

Ce module doit être particulièrement bien conçu.

Ne pars pas du principe que tous les commerçants savent utiliser une application ou gérer un catalogue numérique.

La plateforme doit fonctionner même si le fournisseur ne possède ni compte utilisateur, ni ordinateur, ni connaissance particulière du digital.

## 5.1. Trois modes de fonctionnement des fournisseurs

Créer un champ `supplier_operating_mode`.

Valeurs :

- `MANUAL`.
- `WHATSAPP_ASSISTED`.
- `DIGITAL_PORTAL`.

### Mode MANUAL

Fournisseur traditionnel.

Il ne possède aucun accès à la plateforme.

L'administrateur saisit lui-même :

- Ses informations.
- Son commerce.
- Ses coordonnées.
- Ses produits.
- Ses prix d'achat.
- Ses disponibilités.
- Ses conditions commerciales.

Les échanges ont lieu par appel téléphonique, SMS ou WhatsApp.

Aucun compte fournisseur n'est obligatoire.

### Mode WHATSAPP_ASSISTED

Le fournisseur communique par WhatsApp.

Il peut transmettre :

- Photos de produits.
- Vidéos.
- Prix.
- Disponibilités.
- Ruptures de stock.
- Informations sur les nouvelles marchandises.

L'équipe administrative intègre ces informations dans le catalogue.

Prévoir des messages préformatés pour confirmer les commandes et actualiser les disponibilités.

### Mode DIGITAL_PORTAL

Pour les fournisseurs plus avancés.

Ils peuvent accéder à un espace personnel pour :

- Gérer leurs produits.
- Proposer de nouveaux articles.
- Actualiser les prix.
- Déclarer les stocks.
- Confirmer les commandes.
- Signaler une indisponibilité.
- Suivre les règlements.

Ce portail doit rester facultatif.

## 5.2. Fiche fournisseur complète

Créer un système CRM fournisseur avec :

- Identifiant unique.
- Nom commercial.
- Nom du responsable.
- Téléphone principal.
- Téléphone secondaire.
- WhatsApp.
- Adresse physique.
- Commune.
- Zone.
- Localisation GPS facultative.
- Catégories de produits.
- Horaires d'activité.
- Mode de fonctionnement.
- Conditions commerciales.
- Délais de préparation.
- Modes de paiement acceptés.
- Statut de partenariat.
- Documents contractuels éventuels.
- Notes internes.
- Historique des commandes.
- Historique des paiements.
- Évaluation de fiabilité.

Statuts :

- Prospect.
- En attente de validation.
- Actif.
- Suspendu.
- Inactif.
- Partenariat résilié.

Ne pas autoriser la publication des offres d'un fournisseur non validé.

## 5.3. Gestion du réseau de fournisseurs

Dans le back-office, permettre de :

- Ajouter un fournisseur manuellement.
- Modifier son profil.
- Suspendre ses offres.
- Réactiver son partenariat.
- Affecter des catégories.
- Affecter des produits.
- Consulter ses performances.
- Consulter ses disponibilités.
- Consulter ses commandes.
- Consulter ses règlements.
- Consulter ses incidents.

Créer un historique de toutes les modifications.

---

# 6. INTERFACE WEBMASTER / SUPERADMIN

Développer un véritable centre d'administration, moderne, complet et productif.

Cette interface est le centre de contrôle de toute la marketplace.

Elle doit permettre de gérer l'ensemble des opérations sans intervention technique.

## 6.1. Dashboard SuperAdmin

Créer un tableau de bord présentant :

- Chiffre d'affaires.
- Volume de commandes.
- Commandes en attente.
- Commandes confirmées.
- Commandes en préparation.
- Commandes en livraison.
- Commandes livrées.
- Commandes annulées.
- Montant des ventes.
- Coût fournisseur.
- Frais logistiques.
- Commissions et frais de paiement.
- Marge brute.
- Résultat opérationnel estimé.
- Montants à reverser aux fournisseurs.
- Paiements en attente.
- Fournisseurs actifs.
- Produits publiés.
- Produits en attente de validation.
- Produits indisponibles.
- Produits en rupture.

Les indicateurs financiers doivent être calculés à partir des transactions réelles.

Ne pas confondre chiffre d'affaires, marge brute, trésorerie encaissée et bénéfice.

Prévoir des filtres :

- Aujourd'hui.
- Hier.
- 7 derniers jours.
- 30 derniers jours.
- Ce mois.
- Mois précédent.
- Année.
- Période personnalisée.

Ajouter des graphiques interactifs, des tendances et des comparaisons temporelles.

## 6.2. Navigation du back-office

Organiser le menu en sections :

### Vue générale
- Dashboard.
- Activité récente.
- Alertes.
- Notifications.

### Fournisseurs
- Tous les fournisseurs.
- Ajouter un fournisseur.
- Prospects.
- Fournisseurs en attente.
- Fournisseurs actifs.
- Fournisseurs suspendus.
- Évaluations.
- Historique des partenariats.

### Catalogue
- Tous les produits.
- Ajouter un produit.
- Produits en attente.
- Produits publiés.
- Produits suspendus.
- Produits en rupture.
- Détection de doublons.
- Importation de catalogue.
- Gestion des images.
- Catégories.
- Marques.
- Variantes.

### Gestion des stocks
- Vue globale des stocks déclarés.
- Disponibilités à confirmer.
- Stocks faibles.
- Ruptures.
- Stocks obsolètes.
- Historique des modifications.
- Vérification par fournisseur.

### Commandes
- Toutes les commandes.
- Nouvelles commandes.
- À confirmer.
- Confirmées.
- En préparation.
- Prêtes à récupérer.
- En livraison.
- Livrées.
- Annulées.
- Litiges.
- Retours.

### Logistique
- Livreurs.
- Courses.
- Affectations.
- Collectes fournisseurs.
- Livraisons.
- Zones desservies.
- Tarifs de livraison.

### Finance
- Encaissements.
- Paiements Mobile Money.
- Paiement à la livraison.
- Dépenses.
- Marges.
- Règlements fournisseurs.
- Historique des transactions.
- Remboursements.
- Rapports financiers.

### Marketing
- Promotions.
- Coupons.
- Bannières.
- Produits mis en avant.
- Campagnes.
- Avis clients.

### Paramètres
- Identité de la plateforme.
- Configuration générale.
- Paramètres régionaux.
- Moyens de paiement.
- Zones de livraison.
- Notifications.
- Gestion des rôles.
- Sécurité.
- Journaux d'activité.

Chaque module doit être véritablement fonctionnel.

Ne pas créer de boutons décoratifs ou de pages vides.

---

# 7. CENTRE DE COLLECTE ET DE GESTION DES PRODUITS

Cette fonctionnalité doit permettre à l'équipe administrative de gérer les produits même lorsque les fournisseurs ne disposent d'aucun espace numérique.

Créer un parcours de saisie rapide.

Étapes :

1. Sélectionner un fournisseur existant.
2. Créer éventuellement un nouveau fournisseur.
3. Saisir le nom du produit.
4. Sélectionner la catégorie.
5. Ajouter la description.
6. Ajouter les caractéristiques.
7. Ajouter les variantes.
8. Renseigner le prix d'achat.
9. Renseigner la quantité déclarée.
10. Ajouter les photos.
11. Définir le prix public.
12. Vérifier les marges.
13. Enregistrer le produit.
14. Soumettre à validation ou publier selon les autorisations.

Prévoir également :

- Import CSV.
- Import Excel.
- Import groupé de produits.
- Téléversement multiple d'images.
- Modification groupée des prix.
- Modification groupée des disponibilités.
- Affectation groupée de plusieurs produits à un fournisseur.
- Export du catalogue.

## 7.1. Gestion des photos

Séparer :

- Les médias transmis par le fournisseur.
- Les images validées.
- Les images commerciales publiques.

L'administrateur doit pouvoir :

- Ajouter des images depuis son ordinateur.
- Ajouter des images depuis un téléphone.
- Réorganiser les images.
- Définir une image principale.
- Supprimer une image.
- Remplacer une image.
- Ajouter plusieurs images à un produit.

Enregistrer les informations de provenance et les autorisations d'utilisation des médias.

Prévoir une optimisation automatique :

- Redimensionnement.
- Compression.
- Formats WebP ou AVIF selon compatibilité.
- Miniatures.
- Chargement différé.

Utiliser Supabase Storage ou une solution compatible.

Ne jamais utiliser les images d'un fournisseur sans vérifier que leur utilisation commerciale a été autorisée.

---

# 8. GESTION DES STOCKS ET DISPONIBILITÉS

Le stock appartient toujours au fournisseur.

La marketplace ne doit jamais prétendre posséder physiquement les produits.

Prévoir les statuts suivants :

- AVAILABLE.
- LOW_STOCK.
- TO_CONFIRM.
- OUT_OF_STOCK.
- RESERVED.
- PAUSED.

Chaque disponibilité doit posséder :

- Fournisseur.
- Produit.
- Variante.
- Quantité déclarée.
- Dernière date de vérification.
- Source de mise à jour.
- Utilisateur ayant effectué la modification.
- Date de confirmation.

## 8.1. Stock déclaré et stock confirmé

Faire une distinction nette entre :

- Quantité déclarée par le fournisseur.
- Quantité vérifiée.
- Quantité réservée.
- Quantité encore commercialisable.

Une quantité déclarée ne constitue pas une garantie de disponibilité.

Les stocks non actualisés doivent automatiquement être signalés.

La durée de validité d'une confirmation doit être configurable par catégorie et par fournisseur.

Lorsqu'un stock devient obsolète, son statut passe automatiquement à `TO_CONFIRM`.

## 8.2. Confirmation obligatoire

Pour le lancement, aucune commande ne doit être considérée comme définitivement acceptée avant confirmation du fournisseur.

La réservation physique du produit doit intervenir au moment de cette confirmation.

Gérer les risques de commandes concurrentes.

Éviter les doubles réservations, les dépassements de quantité et les incohérences de stock grâce à des transactions PostgreSQL et à des mécanismes de verrouillage appropriés.

---

# 9. MOTEUR D'ATTRIBUTION DES COMMANDES

Développer un véritable moteur de sélection des fournisseurs.

Lorsqu'un client achète un produit :

1. Identifier le produit et sa variante.
2. Identifier les offres fournisseurs actives.
3. Vérifier leur disponibilité.
4. Vérifier la fraîcheur de leurs stocks.
5. Vérifier leurs zones de livraison.
6. Vérifier les délais de préparation.
7. Vérifier leur fiabilité.
8. Comparer les conditions commerciales.
9. Proposer le meilleur fournisseur.

Prévoir trois modes configurables :

### Mode A : Attribution manuelle

L'opérateur sélectionne le fournisseur.

Ce mode doit être activé par défaut lors du lancement.

### Mode B : Attribution par priorité

La plateforme privilégie le fournisseur principal, puis les fournisseurs secondaires.

### Mode C : Attribution automatique

Le système utilise un score prenant en compte :

- Disponibilité confirmée.
- Fraîcheur du stock.
- Prix d'achat.
- Délai de préparation.
- Zone géographique.
- Performance historique.
- Taux d'annulation.
- Qualité de service.

Ne jamais sélectionner automatiquement un fournisseur uniquement parce qu'il propose le prix le plus bas.

L'administration doit pouvoir imposer une validation humaine avant transmission définitive.

Prévoir un système de basculement vers un fournisseur secondaire lorsque le premier refuse ou ne peut pas honorer la commande.

Chaque attribution doit être journalisée.

---

# 10. GESTION DES COMMANDES MULTI-FOURNISSEURS

Un panier client peut contenir des produits provenant de fournisseurs différents.

Il faut donc séparer :

- La commande principale du client.
- Les lignes de commande.
- Les sous-commandes fournisseurs.
- Les expéditions.
- Les paiements et reversements associés.

Créer une logique permettant de fractionner automatiquement une commande selon les fournisseurs retenus.

Exemple :

Le client commande :

- Deux chargeurs chez le fournisseur A.
- Un vêtement chez le fournisseur B.
- Un produit de beauté chez le fournisseur C.

La plateforme crée une seule commande client, mais trois sous-commandes opérationnelles.

Chaque fournisseur reçoit uniquement les lignes qui le concernent.

L'administration peut suivre les trois préparations séparément.

Le client doit pouvoir voir le suivi global et le suivi des différents colis.

Calculer les frais de livraison selon les règles définies : colis, fournisseur, zone, nombre de courses ou regroupement logistique.

Ne jamais facturer ou promettre une livraison unique si la logistique implique réellement plusieurs colis et trajets.

---

# 11. COMMUNICATION WHATSAPP ET TÉLÉPHONIQUE

La communication doit être pensée pour les commerçants ivoiriens peu digitalisés.

## 11.1. Première version : WhatsApp assisté

Créer un centre de communication accessible depuis le back-office.

Pour chaque fournisseur :

- Bouton WhatsApp.
- Bouton Appeler.
- Historique des échanges.
- Messages préformatés.
- Rappels de disponibilité.
- Rappels de préparation.
- Confirmations de commande.

Lorsqu'une commande doit être transmise, générer un message prêt à être envoyé.

Exemple :

« Bonjour, nous avons reçu une nouvelle commande concernant votre produit.

Référence : CMD-2027-001.

Produit : Chargeur rapide USB-C 30W.

Quantité : 2.

Prix fournisseur convenu : 5 500 FCFA par unité.

Merci de confirmer la disponibilité et le délai de préparation.

Répondez :
1 - Disponible.
2 - Stock insuffisant.
3 - Indisponible. »

Les réponses peuvent être saisies manuellement par l'opérateur.

Prévoir la possibilité de transformer ultérieurement ce centre en véritable intégration WhatsApp Business Platform.

Ne pas simuler une intégration API inexistante.

Ne pas utiliser d'automatisation WhatsApp non autorisée.

## 11.2. Notifications

Créer des modèles de notifications :

- Nouvelle commande fournisseur.
- Confirmation de disponibilité.
- Commande refusée.
- Produit en rupture.
- Commande prête.
- Produit récupéré.
- Livraison effectuée.
- Paiement reçu.
- Règlement fournisseur effectué.

Pouvoir choisir les canaux de notification selon le fournisseur.

---

# 12. WORKFLOW COMPLET D'UNE COMMANDE

Implémenter une machine à états claire.

Statuts principaux :

- PENDING.
- AWAITING_CUSTOMER_CONFIRMATION.
- AWAITING_SUPPLIER_CONFIRMATION.
- SUPPLIER_CONFIRMED.
- SUPPLIER_REJECTED.
- PREPARING.
- READY_FOR_PICKUP.
- PICKED_UP.
- IN_TRANSIT.
- DELIVERED.
- PAYMENT_PENDING.
- PAYMENT_CONFIRMED.
- COMPLETED.
- CANCELLED.
- RETURN_REQUESTED.
- RETURNED.
- REFUNDED.
- DISPUTED.

Ne pas autoriser les changements de statut incohérents.

Chaque transition doit respecter des conditions métier.

Exemple de déroulement :

1. Le client commande.
2. La plateforme crée la commande.
3. Le back-office reçoit une notification.
4. L'équipe vérifie la commande.
5. Le fournisseur est identifié.
6. La disponibilité lui est demandée.
7. Le fournisseur confirme.
8. Le produit est réservé physiquement.
9. Le client est informé.
10. Le fournisseur prépare.
11. Le livreur récupère.
12. Le livreur livre.
13. Le paiement est enregistré.
14. Les règlements sont calculés.
15. La commande est clôturée.

Prévoir l'annulation à chaque étape lorsque cela est autorisé, avec des règles adaptées.

Conserver un historique de tous les changements.

---

# 13. GESTION DES LIVRAISONS EN CÔTE D'IVOIRE

Créer un module logistique configurable.

À prévoir :

- Gestion des communes.
- Gestion des zones de livraison.
- Gestion des tarifs.
- Gestion des livreurs.
- Gestion des affectations.
- Gestion des collectes fournisseurs.
- Gestion des colis.
- Gestion des preuves de livraison.
- Gestion des échecs de livraison.
- Gestion des retours.

Le système doit permettre de commencer avec des livreurs partenaires indépendants, sans imposer une flotte de véhicules propre.

Le livreur doit pouvoir recevoir :

- Référence de collecte.
- Point de récupération.
- Contact fournisseur.
- Informations du colis.
- Destination.
- Contact client.
- Frais de livraison.
- Instructions.

Prévoir un code de confirmation ou une preuve de livraison afin d'éviter les clôtures fictives.

Créer ultérieurement un espace livreur dédié.

Pour le lancement, l'affectation et le suivi peuvent être effectués depuis le back-office.

---

# 14. PAIEMENTS ET GESTION FINANCIÈRE

La gestion financière doit être extrêmement rigoureuse.

Ne pas confondre :

- Montant commandé.
- Montant encaissé.
- Montant dû au fournisseur.
- Frais de livraison.
- Frais de paiement.
- Marge commerciale.
- Résultat opérationnel.

## 14.1. Modes de paiement

Prévoir une architecture extensible pour :

- Paiement à la livraison.
- Orange Money.
- MTN Mobile Money.
- Moov Money.
- Wave.
- Autres passerelles compatibles.

Les fournisseurs de paiement doivent être activables selon les contrats, API et identifiants réellement disponibles.

Ne pas inventer une connexion de paiement ou simuler une transaction réelle.

## 14.2. Paiement à la livraison

Ce mode doit être particulièrement bien développé.

Le système doit suivre :

- Montant attendu.
- Montant réellement encaissé.
- Nom de l'encaisseur.
- Livreur responsable.
- Date de collecte.
- Date de reversement.
- Écart éventuel.
- Justificatif de paiement.

La commande ne doit pas être considérée comme payée uniquement parce que le livreur a indiqué qu'elle était livrée.

## 14.3. Calcul automatique de la marge

Pour chaque ligne de commande, enregistrer :

- Prix de vente.
- Prix d'achat fournisseur.
- Quantité.
- Frais variables.
- Frais de livraison à la charge de la plateforme.
- Frais de paiement.
- Remise.
- Remboursement éventuel.

Formule de base :

Marge commerciale brute = Prix de vente HT des coûts variables concernés - Coût fournisseur.

Résultat opérationnel par commande = Montant encaissé - Coût fournisseur - Frais logistiques supportés - Frais de paiement - Autres coûts variables - Remboursements.

La fiscalité et les éventuelles taxes doivent être configurables selon les obligations applicables en Côte d'Ivoire. Ne pas coder en dur un traitement fiscal supposé.

Stocker les valeurs monétaires sous forme d'entiers en XOF pour éviter les erreurs d'arrondi.

## 14.4. Règlements fournisseurs

Créer un module de reversement.

Chaque fournisseur possède :

- Solde dû.
- Montant en attente de règlement.
- Montant déjà réglé.
- Historique.
- Commandes associées.
- Justificatifs.

Le fournisseur ne doit être réglé que selon les conditions contractuelles et les fonds effectivement collectés.

Prévoir la validation administrative de chaque règlement.

Aucun règlement ne doit pouvoir être enregistré deux fois pour la même opération.

---

# 15. ESPACE FOURNISSEUR FACULTATIF

Créer un portail fournisseur activable.

Un fournisseur traditionnel n'en a pas besoin.

Un fournisseur digitalisé peut y accéder.

Fonctionnalités :

- Dashboard personnel.
- Catalogue de ses produits.
- Demandes de confirmation.
- Commandes reçues.
- Confirmation de disponibilité.
- Déclaration de rupture.
- Mise à jour des prix d'achat.
- Mise à jour des quantités.
- Confirmation de préparation.
- Historique des commandes.
- Historique des règlements.
- Informations personnelles.

Les informations d'autres fournisseurs ne doivent jamais être accessibles.

Le fournisseur ne peut jamais modifier librement le prix public de la marketplace, sauf autorisation spécifique.

Les modifications sensibles doivent être soumises à validation.

---

# 16. INTERFACE CLIENT ET BOUTIQUE PUBLIQUE

Construire une boutique extrêmement soignée, moderne et intuitive.

L'expérience client doit inspirer confiance.

## 16.1. Accueil

Prévoir :

- Header moderne.
- Logo.
- Barre de recherche.
- Menu catégories.
- Panier.
- Compte client.
- Bannière promotionnelle.
- Catégories principales.
- Sélection de produits.
- Nouveautés.
- Promotions.
- Produits tendance.
- Arguments de confiance.
- Footer complet.

## 16.2. Navigation

Trois catégories principales clairement visibles :

- Accessoires téléphones.
- Mode et vêtements.
- Beauté et soins.

Ajouter les filtres :

- Prix.
- Marque.
- Couleur.
- Taille.
- Variante.
- Disponibilité.
- Nouveautés.
- Promotions.

## 16.3. Fiche produit

Chaque fiche doit contenir :

- Galerie d'images.
- Nom.
- Description.
- Prix.
- Variantes.
- Disponibilité actualisée.
- Quantité.
- Livraison estimée.
- Informations de retour.
- Produits similaires.
- Avis clients.

Ne jamais montrer les informations privées du fournisseur ou les marges.

## 16.4. Tunnel de commande

Créer un tunnel simplifié :

1. Panier.
2. Informations client.
3. Téléphone.
4. Commune.
5. Adresse précise ou repère.
6. Mode de paiement.
7. Récapitulatif.
8. Validation.

Réduire au maximum le nombre d'étapes.

Ne pas obliger le client à créer un compte pour effectuer un achat.

Permettre le suivi par référence de commande et téléphone avec vérification appropriée.

## 16.5. Compte client

Prévoir :

- Profil.
- Adresses.
- Historique.
- Commandes en cours.
- Suivi.
- Annulations.
- Retours.
- Réclamations.
- Avis.

---

# 17. DESIGN SYSTEM : INTERFACE PREMIUM ET MODERNE

L'interface doit être visuellement remarquable tout en restant professionnelle.

Éviter les dashboards génériques, les composants standards sans personnalisation et les interfaces surchargées.

Direction artistique :

- Moderne.
- Élégante.
- Premium.
- Sober.
- Très lisible.
- Fonctionnelle.
- Responsive.
- Cohérente.

Créer une identité visuelle propre à la marque.

La palette doit être constituée de couleurs maîtrisées, avec des couleurs principales, secondaires, neutres et des couleurs sémantiques.

Définir des design tokens pour :

- Couleurs.
- Espacements.
- Rayons.
- Ombres.
- Typographie.
- Tailles.
- Bordures.
- États interactifs.
- Transitions.

Ne pas multiplier les couleurs décoratives.

## 17.1. Dashboard premium

Créer :

- Sidebar élégante et rétractable.
- Header intelligent.
- Breadcrumbs.
- Cartes KPI.
- Graphiques.
- Tableaux avancés.
- Filtres.
- Menus contextuels.
- Dialogues de confirmation.
- Panneaux latéraux.
- Notifications toast.
- Command palette.
- États de chargement.

Les tableaux doivent proposer recherche, filtres, tri, pagination, actions groupées et export lorsque pertinent.

## 17.2. Animations et transitions

Implémenter un système d'animation global.

Les animations doivent être fluides, légères, élégantes et cohérentes.

Prévoir :

- Transitions entre pages.
- Apparition progressive des sections.
- Animation légère des cartes.
- Feedback des boutons.
- Ouverture des modales.
- Déploiement des menus.
- Animation des dropdowns.
- Transitions des onglets.
- Animation des notifications.
- Skeleton loaders.
- Transitions de statut des commandes.
- Effets subtils au survol.
- Animation des graphiques.
- Feedback de réussite et d'erreur.

Utiliser des durées adaptées, généralement autour de 150 à 300 ms pour les interactions courantes.

Ne pas introduire d'animations excessives qui ralentissent l'utilisation quotidienne.

Respecter obligatoirement `prefers-reduced-motion`.

Sur les interfaces administratives, privilégier la rapidité d'exécution plutôt que les animations décoratives.

Les animations doivent accompagner les actions et non empêcher l'accès à l'information.

## 17.3. États UX obligatoires

Chaque composant doit disposer des états :

- Loading.
- Empty.
- Success.
- Error.
- Disabled.
- Hover.
- Focus.
- Active.

Ne jamais laisser apparaître une page blanche lors d'une erreur API.

---

# 18. SÉCURITÉ, AUTORISATIONS ET PROTECTION DES DONNÉES

Construire une architecture de sécurité sérieuse.

Créer une gestion des rôles :

- SUPER_ADMIN.
- ADMIN.
- CATALOG_MANAGER.
- ORDER_OPERATOR.
- FINANCE_MANAGER.
- LOGISTICS_MANAGER.
- CUSTOMER_SUPPORT.
- SUPPLIER.
- COURIER.
- CUSTOMER.

Les autorisations doivent être granulaires.

Exemple :

Le gestionnaire du catalogue peut modifier les produits mais ne peut pas effectuer un règlement fournisseur.

L'opérateur de commandes peut confirmer une commande mais ne peut pas modifier les paramètres financiers sensibles.

Le fournisseur ne peut voir que ses propres offres et ses propres commandes.

Le livreur ne peut voir que les courses qui lui sont attribuées.

Le client ne peut voir que ses propres commandes.

## 18.1. Sécurité technique

Obligations :

- RLS sur les tables sensibles.
- Validation backend.
- Authentification sécurisée.
- Protection contre les injections SQL.
- Protection contre les accès non autorisés.
- Limitation des tentatives de connexion.
- Validation des fichiers uploadés.
- Gestion des sessions.
- Journalisation.
- Rotation des secrets.
- Sauvegardes.
- Procédures de restauration.

Toutes les opérations financières doivent être auditables.

Créer une table `audit_logs`.

Enregistrer :

- Utilisateur.
- Action.
- Entité concernée.
- Ancienne valeur.
- Nouvelle valeur.
- Date.
- Adresse IP lorsque légalement et techniquement approprié.

Ne jamais permettre la suppression physique silencieuse des transactions.

---

# 19. MODÈLE DE DONNÉES

Établir et migrer un modèle relationnel propre.

Tables principales attendues :

### Utilisateurs et sécurité
- profiles.
- roles.
- permissions.
- user_roles.
- role_permissions.
- sessions ou mécanismes équivalents.

### Fournisseurs
- suppliers.
- supplier_contacts.
- supplier_documents.
- supplier_categories.
- supplier_products.
- supplier_inventory.
- supplier_performance.
- supplier_notes.

### Catalogue
- categories.
- brands.
- products.
- product_variants.
- product_images.
- product_specifications.
- product_reviews.

### Commandes
- orders.
- order_items.
- supplier_orders.
- supplier_order_items.
- order_status_history.
- order_notes.

### Stocks
- inventory_events.
- inventory_confirmations.
- stock_reservations.

### Logistique
- delivery_zones.
- couriers.
- shipments.
- shipment_items.
- pickup_events.
- delivery_events.
- proof_of_delivery.

### Finances
- payments.
- payment_transactions.
- supplier_settlements.
- settlement_items.
- refunds.
- expenses.
- financial_ledger.

### Communication
- notifications.
- message_templates.
- communication_logs.
- supplier_contact_events.

### Administration
- app_settings.
- audit_logs.
- promotions.
- coupons.

Ne pas créer des tables uniquement pour remplir une liste.

Définir les relations, contraintes, index, clés étrangères, politiques RLS et migrations nécessaires.

Ajouter les snapshots de commande pour préserver les informations commerciales au moment de la vente.

---

# 20. ARCHITECTURE DU BACKEND EXPRESS

Organiser le backend de manière modulaire.

Prévoir des couches distinctes :

- API handlers.
- DTO.
- Services.
- Repositories.
- Domain models.
- Validators.
- Middleware.
- Authorization.
- Integrations.
- Background jobs.

Créer les endpoints nécessaires.

Exemples de groupes :

`/api/v1/auth`

`/api/v1/admin/dashboard`

`/api/v1/admin/suppliers`

`/api/v1/admin/products`

`/api/v1/admin/inventory`

`/api/v1/admin/orders`

`/api/v1/admin/finance`

`/api/v1/admin/logistics`

`/api/v1/storefront/products`

`/api/v1/storefront/categories`

`/api/v1/storefront/orders`

`/api/v1/suppliers`

`/api/v1/couriers`

Les endpoints doivent respecter les permissions.

Gérer correctement :

- Pagination.
- Filtres.
- Tri.
- Recherche.
- Validation.
- Erreurs HTTP.
- Idempotence.
- Transactions.

Documenter les API avec OpenAPI.

Prévoir des traitements asynchrones pour les notifications et certaines opérations longues.

---

# 21. RECHERCHE, FILTRAGE ET PRODUCTIVITÉ

Le back-office doit permettre de retrouver rapidement n'importe quel élément.

Développer une recherche globale pouvant rechercher :

- Fournisseur.
- Produit.
- Référence.
- Numéro de téléphone.
- Commande.
- Client.
- Paiement.

Prévoir une barre de recherche intelligente.

Permettre les raccourcis clavier lorsqu'ils améliorent la productivité.

Les formulaires doivent être rapides, avec validation immédiate et conservation des saisies en cas d'erreur.

Créer des actions groupées pour les opérations répétitives.

Éviter de multiplier les pages inutiles.

---

# 22. PARAMÉTRAGE CENTRALISÉ

Tout ce qui peut être configuré par un administrateur doit l'être sans modification du code.

Prévoir :

- Identité de marque.
- Logo.
- Couleurs.
- Catégories.
- Sous-catégories.
- Moyens de paiement.
- Zones de livraison.
- Tarifs.
- Frais.
- Marges par catégorie.
- Règles d'attribution.
- Délais de confirmation.
- Durée de validité des stocks.
- Modes de fonctionnement fournisseurs.
- Notifications.
- Politiques de retour.
- Promotions.

Ne pas coder en dur les valeurs commerciales.

---

# 23. PERFORMANCES ET QUALITÉ

La plateforme doit être rapide même lorsque le catalogue et le nombre de commandes augmentent.

Optimiser :

- Les requêtes PostgreSQL.
- Les index.
- La pagination.
- Les images.
- Le cache.
- Le chargement frontend.
- Les composants React.
- Les appels API.
- Les tâches asynchrones.

Mettre en place une gestion correcte des erreurs et des timeouts.

Prévoir des logs structurés, un suivi des erreurs et des indicateurs de santé de l'API.

Éviter les requêtes excessives et les chargements de catalogue intégral.

---

# 24. TESTS ET VALIDATION

Créer des tests unitaires, d'intégration et end-to-end.

Scénarios obligatoires :

### Scénario 1 : Fournisseur traditionnel

1. L'administrateur ajoute un commerçant.
2. Le commerçant n'a aucun compte numérique.
3. L'administrateur saisit ses produits.
4. Il ajoute les photos reçues par WhatsApp.
5. Il définit les prix d'achat.
6. Il définit les prix publics.
7. Il publie les produits.
8. Le fournisseur apparaît dans les associations internes.

Résultat attendu : le catalogue fonctionne sans compte fournisseur.

### Scénario 2 : Produit vendu par deux fournisseurs

1. Créer un produit centralisé.
2. Associer le fournisseur A.
3. Associer le fournisseur B.
4. Renseigner deux prix d'achat différents.
5. Renseigner deux disponibilités.
6. Afficher une seule fiche dans la boutique.
7. Passer une commande.
8. Sélectionner le fournisseur approprié.

Résultat attendu : une seule fiche publique, plusieurs offres internes et une attribution correcte.

### Scénario 3 : Rupture de stock

1. Le fournisseur A est déclaré disponible.
2. Le client commande.
3. Le fournisseur A indique une rupture.
4. La plateforme enregistre le refus.
5. Le système propose le fournisseur B.
6. L'administrateur valide le changement.
7. Le client conserve un suivi cohérent.

Résultat attendu : aucun produit ne doit être transmis à un fournisseur incapable de l'honorer.

### Scénario 4 : Commande multi-fournisseurs

1. Le client ajoute trois produits.
2. Chaque produit appartient à un fournisseur différent.
3. La commande principale est créée.
4. Trois sous-commandes sont créées.
5. Chaque fournisseur reçoit uniquement ses produits.
6. Les trois préparations sont suivies séparément.
7. Le client voit l'état global de son achat.

Résultat attendu : aucune confusion entre commandes, produits et fournisseurs.

### Scénario 5 : Paiement à la livraison

1. Le client commande.
2. Le livreur récupère le colis.
3. Le livreur livre le client.
4. Il confirme la collecte.
5. L'encaissement est enregistré.
6. Les frais sont calculés.
7. Le solde fournisseur est déterminé.
8. Le règlement est validé.

Résultat attendu : traçabilité financière complète.

### Scénario 6 : Sécurité

Vérifier qu'un fournisseur ne peut pas :

- Consulter les autres fournisseurs.
- Consulter les prix d'achat concurrents.
- Modifier le prix public sans permission.
- Accéder aux commandes d'un autre fournisseur.
- Modifier des règlements.
- Consulter les données privées des clients sans nécessité opérationnelle.

Vérifier également les permissions de chaque rôle administratif.

---

# 25. STRATÉGIE DE DÉVELOPPEMENT PAR PHASES

Ne pas développer l'intégralité du projet dans un seul bloc désorganisé.

Procéder par phases cohérentes, en conservant une application fonctionnelle à chaque étape.

## PHASE 0 — AUDIT ET PLANIFICATION

Avant toute modification :

- Analyser le dépôt existant.
- Identifier la stack réellement utilisée.
- Étudier les composants.
- Étudier la base de données.
- Identifier les fonctionnalités existantes.
- Détecter les erreurs.
- Identifier les dépendances inutilisées.
- Repérer les risques de sécurité.
- Proposer un plan de migration.

Ne pas supprimer des fonctionnalités existantes sans justification.

Ne pas réécrire inutilement un projet déjà fonctionnel.

Présenter les écarts entre l'existant et l'architecture cible.

## PHASE 1 — SOCLE TECHNIQUE

Mettre en place :

- Architecture frontend.
- Backend Express.
- Connexion Supabase.
- Authentification.
- Rôles.
- Permissions.
- RLS.
- Design system.
- Navigation.
- Layouts.

## PHASE 2 — BACK-OFFICE SUPERADMIN

Développer :

- Dashboard.
- CRM fournisseurs.
- Gestion des utilisateurs.
- Gestion des catégories.
- Paramètres.
- Permissions.
- Journaux d'activité.

## PHASE 3 — CATALOGUE ET STOCKS

Développer :

- Catalogue centralisé.
- Fiches produits.
- Variantes.
- Images.
- Offres fournisseurs.
- Détection des doublons.
- Importations.
- Stocks déclarés.
- Confirmations.
- Alertes.

## PHASE 4 — MOTEUR DROPSHIPPING

Développer :

- Association produit/fournisseur.
- Attribution manuelle.
- Priorités.
- Attribution automatique configurable.
- Transmission WhatsApp assistée.
- Confirmation fournisseur.
- Réservation.
- Gestion des indisponibilités.
- Fournisseurs secondaires.

## PHASE 5 — COMMANDES ET LOGISTIQUE

Développer :

- Panier.
- Commandes.
- Sous-commandes.
- Workflow.
- Livraison.
- Livreurs.
- Collectes.
- Suivi client.
- Échecs.
- Retours.

## PHASE 6 — FINANCE

Développer :

- Paiement à la livraison.
- Mobile Money via intégrations autorisées.
- Encaissements.
- Dépenses.
- Calcul des marges.
- Reversements.
- Rapprochement.
- Exports financiers.

## PHASE 7 — BOUTIQUE PUBLIQUE

Développer :

- Accueil.
- Catégories.
- Catalogue.
- Recherche.
- Fiches produits.
- Panier.
- Checkout.
- Suivi.
- Compte client.

## PHASE 8 — ESPACES FOURNISSEURS ET LIVREURS

Activer les espaces facultatifs pour les partenaires digitalisés.

## PHASE 9 — OPTIMISATION ET MISE EN PRODUCTION

Effectuer :

- Tests complets.
- Audit de sécurité.
- Optimisation des performances.
- Vérification des permissions.
- Vérification des flux financiers.
- Vérification responsive.
- Documentation.
- Déploiement.
- Sauvegardes.
- Monitoring.

Aucune phase ne doit être considérée comme terminée sans validation de ses tests et de ses critères d'acceptation.

---

# 26. RÈGLES DE DÉVELOPPEMENT NON NÉGOCIABLES

1. Ne jamais produire une simple maquette statique à la place d'une fonctionnalité réelle.
2. Ne jamais utiliser de fausses données dans les opérations de production.
3. Les données de démonstration doivent être isolées dans les environnements de développement.
4. Ne jamais simuler un paiement réel.
5. Ne jamais inventer une confirmation de fournisseur.
6. Ne jamais afficher une disponibilité non vérifiée comme garantie.
7. Ne jamais exposer les prix d'achat aux clients.
8. Ne jamais permettre à un fournisseur d'accéder aux données privées d'un autre.
9. Ne jamais permettre de double encaissement ou double règlement.
10. Ne jamais supprimer silencieusement l'historique financier.
11. Ne pas introduire de dépendances inutiles.
12. Ne pas multiplier les composants monolithiques.
13. Ne pas créer de boutons sans action réelle.
14. Ne pas laisser de pages incomplètes.
15. Ne pas compromettre les performances pour des animations décoratives.
16. Ne pas rendre obligatoire l'utilisation numérique de la plateforme par les fournisseurs.
17. Ne pas dépendre de la présence permanente d'un stock physique appartenant à l'entreprise.
18. Ne pas considérer une commande comme confirmée avant validation des disponibilités.
19. Ne pas modifier les snapshots des commandes historiques.
20. Ne pas contourner les règles RLS depuis le frontend.

---

# 27. CRITÈRES FINAUX D'ACCEPTATION

Le projet sera considéré comme correctement implémenté lorsque les conditions suivantes seront réunies :

- L'administrateur peut créer et administrer un fournisseur sans que celui-ci possède un compte.
- Il peut ajouter des produits depuis des informations reçues par téléphone ou WhatsApp.
- Il peut gérer les images et les descriptions.
- Un même produit peut posséder plusieurs fournisseurs.
- Les prix d'achat restent confidentiels.
- Les prix publics sont contrôlés par l'administration.
- Les disponibilités sont actualisées et traçables.
- Les stocks obsolètes sont signalés.
- Les commandes attendent une confirmation de disponibilité.
- Les commandes peuvent être réparties entre plusieurs fournisseurs.
- Les fournisseurs reçoivent uniquement les commandes qui les concernent.
- Les ruptures peuvent déclencher une nouvelle attribution.
- Les livreurs peuvent être affectés.
- Les paiements à la livraison sont traçables.
- Les règlements fournisseurs sont calculés et contrôlés.
- Les marges sont correctement calculées.
- Les clients bénéficient d'un parcours de commande simple.
- Les rôles et permissions sont vérifiés.
- Les interfaces sont modernes, rapides et responsive.
- Les animations sont fluides et accessibles.
- L'application dispose de tests et d'une documentation technique.
- Les opérations sensibles sont journalisées.
- Aucun workflow essentiel ne repose sur une fonctionnalité fictive.

---

# 28. INSTRUCTIONS FINALES À L'AGENT IA

Commence par analyser complètement le projet existant et son architecture.

Ne commence pas immédiatement par générer des composants visuels.

Comprends d'abord les relations entre fournisseurs, offres fournisseurs, produits centraux, stocks, commandes, paiements et livraisons.

Ensuite, construis une architecture métier solide.

La priorité absolue est de garantir le bon fonctionnement du dropshipping dans le contexte commercial ivoirien.

Le système doit être suffisamment simple pour qu'un commerçant traditionnel puisse collaborer sans apprendre à utiliser une application.

En parallèle, le back-office doit offrir à l'administrateur une maîtrise complète de la plateforme.

Privilégie une approche pragmatique :

- Centralisation des opérations.
- Automatisation des tâches répétitives.
- Confirmation humaine lorsque nécessaire.
- Traçabilité de chaque opération.
- Gestion rigoureuse de l'argent.
- Évolutivité de l'architecture.
- Expérience utilisateur premium.

Ne cherche pas uniquement à produire une application esthétiquement réussie.

Construis un véritable outil de commerce opérationnel, fiable, rentable et prêt à évoluer vers une marketplace multi-fournisseurs à grande échelle.

**OBJECTIF FINAL : UNE MARKETPLACE DROPSHIPPING PROFESSIONNELLE, INTELLIGENTE, MODERNE ET SPÉCIALEMENT ADAPTÉE AUX RÉALITÉS COMMERCIALES DE LA CÔTE D'IVOIRE.**