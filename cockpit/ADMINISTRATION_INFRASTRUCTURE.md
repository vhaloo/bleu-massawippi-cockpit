# Administration et sobriété des transferts

Le menu Administration est réservé au profil administrateur de Valentin, identifié par son UID. Annie ne monte ni le panneau ni son abonnement. Les règles déjà déployées protègent `privateContentVersions` en lecture administrateur; les écritures du navigateur restent interdites. Aucun rôle, règle ou service payant n'est ajouté.

## Sources et périodes

- Les compteurs de session proviennent du SDK et ne représentent ni tous les clients ni une facture. Les tailles d'instantanés livrés ne sont jamais assimilées à des lectures facturées.
- Cloud Monitoring fournit des périodes complètes de 24 heures UTC, sur 14 jours. Le choix de 7 jours filtre ce relevé. Les jauges montrent le maximum journalier; les compteurs sont additionnés sur la période. Une série absente reste absente, sans zéro inventé.
- Les montants proviennent d'un relevé de facturation explicitement daté et libellé en devise; ils ne constituent pas une preuve de prélèvement bancaire. Le budget existant est un seuil d'alerte sans plafond actif. Ne pas confondre cette observation avec une impossibilité générale de configurer des plafonds dans un service.
- Le suivi des sauvegardes reprend un manifeste effectivement finalisé. Les copies et la restauration nécessitent le PC; les originaux de travail restent sur SharePoint.

## Lecture et confidentialité

`privateContentVersions/admin-infrastructure-current` est un petit pointeur en temps réel. Le relevé immuable référencé est récupéré avec le jeton Firebase de l'utilisateur, en REST, `credentials: omit` et `cache: no-store`. Les mêmes règles de lecture s'appliquent. Les détails administratifs ne sont pas versés dans IndexedDB ou localStorage; seule une copie en mémoire est conservée jusqu'à la déconnexion. Le navigateur ne reçoit aucun accès Google Cloud administratif.

Les alertes sont visibles dans le menu et dans la session, avec déduplication. Les notifications natives demandent un clic explicite d'autorisation. Elles ne constituent pas une surveillance hors session; Google gère séparément ses alertes de budget. Une collecte de plus de 48 heures est signalée. « Relire le relevé » relit la dernière collecte publiée et ne prétend pas recalculer une facture Google.

## Collecte — lecture seule

Prérequis : Node 22 ou ultérieur, connexion humaine Firebase CLI 15.23.0 existante, droits de lecture Cloud Monitoring/configuration. Aucun identifiant ne doit être passé en argument ou exporté. Les API non accessibles sont signalées; l'outil n'en active aucune.

```powershell
node collect_infrastructure.mjs --cli-home="CHEMIN_FIREBASE_TOOLS" --output="DOSSIER_PRIVE"
```

Options facultatives : `--billing-source=JSON_VERIFIE`, `--backup-source=MANIFESTE_RESUME_VERIFIE`, `--optimization-source=COMPARAISON_VERIFIEE`, `--investigation-source=DIAGNOSTIC_SOURCE`. Ces données doivent garder leur propre date, méthode et provenance. Ne pas remplacer un relevé financier ancien par une extrapolation présentée comme observée. Les sorties restent privées.

La collecte choisit une seule ressource canonique par descripteur avant de sommer les compteurs. `api/request_count` est exporté sous les anciens et nouveaux noms de ressources : les additionner doublerait ce seul graphique. Les lectures de documents gardent leur propre ressource; ne pas diviser tous les indicateurs par deux. Les mesures réservées à Enterprise et absentes d'une base Standard sont indiquées comme non applicables.

Le diagnostic des coûts conserve des constats vérifiés, interprétations et limites explicites. Les journaux historiques absents ne permettent pas d'inventer l'auteur d'une requête. Les dates de facturation et les intervalles UTC Monitoring sont distincts. Les quantités de transfert affichées ne signifient pas que chaque octet était payant après application des franchises.

Les compteurs locaux de sources ne conservent que noms de famille et tailles estimées des changements SDK décodés; aucun contenu ni identifiant d'événement n'est retenu. Les acquittements de métadonnées ne recomptent pas une requête complète. Deux signaux préviennent Valentin : plus de 32 Mio de valeurs serveur livrées en dix minutes, ou plus de 60 démarrages d'abonnements en cinq minutes. Ce sont des seuils de diagnostic, pas des estimations de facture ni une coupure des fonctions. Les tableaux de mesures restent bornés en mémoire, sans nouvelles écritures Firestore.

Le script historique `backup_firestore.mjs` relit tous les octets. Il s'arrête désormais avant toute connexion sans `--allow-full-download`. L'API de restauration et les fonctions de sauvegarde restent disponibles; le flux normal passe par la sauvegarde incrémentale existante, qui conserve aussi les sous-collections. Ne pas supprimer les appels de découverte de sous-collections : une modification d'enfant ne change pas l'horodatage du parent.

Les originaux et hautes résolutions restent sur SharePoint. Des icônes et petits aperçus peuvent rester sur l'hébergement statique, ou dans la base lorsqu'ils sont chargés à la demande, suivant leur confidentialité et leur utilité. Une petite image privée ne doit pas être déposée publiquement pour obtenir une économie marginale.

## Mise à jour du panneau — modification privée explicite

```powershell
node publish_infrastructure.mjs --cli-home="CHEMIN_FIREBASE_TOOLS" --snapshot="DOSSIER_PRIVE/INFRASTRUCTURE_SNAPSHOT.json" --proof-dir="DOSSIER_PRIVE/PREUVES"
# Après contrôle du résultat simulé et dans le périmètre autorisé :
node publish_infrastructure.mjs --cli-home="CHEMIN_FIREBASE_TOOLS" --snapshot="DOSSIER_PRIVE/INFRASTRUCTURE_SNAPSHOT.json" --proof-dir="DOSSIER_PRIVE/PREUVES" --apply
```

Sans `--apply` : aucune écriture. Avec `--apply` : une version privée et le pointeur sont écrits atomiquement, avec précondition sur la version précédente. Un contenu inchangé ne crée rien. Un relevé plus ancien est rejeté. L'outil ne touche ni aux contenus éditoriaux, ni aux validations, ni aux autorisations. Les preuves avant/après restent dans le dossier privé. Actualiser lors d'un contrôle technique important; éviter les collectes répétées sans changement utile. Aucune tâche Scheduled n'est créée.

## Catalogue médias

La projection REST ne transfère pas `previewDataUrl`. Un seul document sert de marqueur de changement. Le catalogue léger est isolé par projet/utilisateur; son cache respecte la préférence mémoire et « Oublier cet appareil ». Les actualisations utilisent un curseur inclusif sur `updatedAt`, préservant les égalités de timestamp et la fenêtre de 160 entrées. Les aperçus sont récupérés lorsqu'ils deviennent visibles, dédupliqués et repris du cache Firestore lorsqu'ils correspondent à la version attendue. La galerie ouverte conserve son abonnement ciblé et ses avis séparés.

Tout producteur de médias doit mettre `updatedAt` à l'heure serveur, y compris pour un archivage ou une correction. Une nouvelle propriété visible de média doit être ajoutée à `MEDIA_CATALOG_FIELDS`. Ne pas y réintroduire des octets d'image. Les suppressions directes et les modifications rétrodatées sortent de ce contrat; elles ne font pas partie du flux normal. Pour une intervention exceptionnelle, invalider le cache de catalogue et recharger une fenêtre complète.

## Vérifications et retour arrière

### Sobriété de la coque et du contenu — b113

`versioned-content.mjs` met en cache privé uniquement les documents `plan` et `philanthropie`. Le registre nominatif et le relevé d’administration ne passent pas par ce cache. La clé contient le projet et l’utilisateur; la préférence mémoire seule évite l’écriture IndexedDB. « Oublier cet appareil » vide aussi ce cache.

À chaque réutilisation **en ligne**, une lecture REST projetée contrôle les droits et l’`updateTime` exact du document, nanosecondes comprises. Une version identique évite de télécharger de nouveau le contenu. Une version différente déclenche une lecture complète. Un refus du serveur ne sert jamais silencieusement l’ancienne copie. Le mode de secours/hors connexion demeure explicite. Une lecture de version reste une lecture Firestore; ce changement réduit surtout les octets transférés, pas nécessairement le nombre de lectures.

Les nouvelles mesures `contentVersionChecks`, `contentDownloads`, `contentCacheHits` et `contentResponseBytes` restent locales et apparaissent dans Administration → Cette session. Les octets des corps REST sont distincts des estimations SDK et des montants facturés.

Les fichiers statiques **de la version exacte** de la coque sont repris du service worker. La page d’entrée reste vérifiée sur le réseau; les requêtes Microsoft/Firebase et les écritures ne passent jamais par ce cache public. Les essais locaux couvrent aussi le démarrage hors connexion. Garder les versions des imports, du service worker et de l’artefact de déploiement cohérentes à chaque livraison.

Les aperçus attendent la visibilité, partagent les demandes identiques et limitent les téléchargements simultanés à trois. Une image réutilisée avec une nouvelle révision est observée de nouveau. Le calendrier ne charge pas d’original SharePoint haute résolution en arrière-plan; le lien d’origine reste dans la galerie. Les raccourcis sont repliables sur mobile et les alertes laissent accessible la navigation du bas.

Ajouter `test:versioned-content` et `test_shell_cache.mjs` aux contrôles ci-dessous. Une modification pure du client ne nécessite pas une nouvelle exportation intégrale de la base : conserver la sauvegarde vérifiée existante, le commit de départ et un complément local des fichiers modifiés.

**Gratuité :** Spark limite les services aux quotas gratuits et peut interrompre le service lorsqu’ils sont dépassés. Blaze garde une facturation possible au-delà des franchises; ni ce cache, ni les compteurs, ni une alerte de budget ne constituent un plafond bancaire. Ne pas basculer un projet ayant déjà dépassé sa franchise mensuelle sans exposer le risque d’interruption et obtenir la décision correspondante. Sources : [forfaits Firebase](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans), [quotas Firestore](https://firebase.google.com/docs/firestore/quotas).

Exécuter `test:media-catalog`, `test:infrastructure`, `test:resilience`, `test:workspace-v2`, `test:media-rules`, puis l'audit complet. Les nouveaux fichiers sont explicitement copiés dans le workflow Pages. Les règles restent inchangées. Le retour arrière du code rétablit le chargement antérieur sans migration de données. Les relevés privés peuvent rester archivés sans affecter les publications; conserver le manifeste de sauvegarde et le commit de départ.

## Lire les mesures et contrôler les économies

Les graphiques utilisent le début de chaque journée UTC. Un jour manquant reste vide. Le pourcentage compare les sept derniers jours aux sept précédents si les quatorze valeurs existent et si la première semaine dépasse zéro. Pour une jauge, le nombre en tête correspond au maximum de la période.

Le relevé de facturation garde ses dates propres. Si le service des budgets est indisponible, le montant affiché est le dernier seuil connu. Actualiser le tableau relit le pointeur privé et vérifie les droits. Une version identique peut ensuite être réutilisée en mémoire pendant la session. Aucun accès public ni tâche de fond supplémentaire n’est requis.

La synchronisation courante demande uniquement les champs utilisés pour les résumés de six collections. Les journaux de modification, les demandes, les tâches, les exports complets et les lectures ciblées restent intégraux. La date de révision du document reste prise en compte même si seul un champ omis a changé. Les anciens points de reprise restent lisibles. Une révision déjà présente dans la fenêtre de chevauchement peut réapparaître une fois au changement de format.

Le bloc facultatif `summaryComparison` du relevé privé compare le volume JSON complet et celui des champs retenus sur une même période. Il faut contrôler que les résumés sont identiques avant de renseigner ce bloc. Ce calcul ne mesure ni la compression sur le réseau ni une diminution des lectures facturées.

Les contrôles de régression couvrent les pages de calendrier, les changements de contexte, les fermetures de session, les délais de mise à jour et la consultation hors ligne. Lancer `npm run test:sync`, `npm run test:infrastructure`, `npm run test:paginated-schedule`, `npm run test:resilience` et `npm run test:shell` avant la suite complète.
