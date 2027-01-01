# Guide d'Utilisation : Connexion & Administration

> **Cyclo Club Saint-Martin Blanmont**  
> *Guide complet d'onboarding, de gestion des rôles et d'accès à l'espace d'administration.*

---

## 1. Vue d'Ensemble & Architecture de Sécurité

L'accès à l'espace d'administration du Club de Blanmont (`/admin`) repose sur une double vérification sécurisée :

```
┌───────────────────────────┐
│     Firebase Auth         │  ──> Vérification des identifiants (Email + Mot de passe)
└─────────────┬─────────────┘
              │
              ▼
┌───────────────────────────┐
│ Realtime Database / Roles │  ──> Vérification du rôle ('Admin', 'President', 'WebMaster')
└─────────────┬─────────────┘
              │
              ▼
┌───────────────────────────┐
│ Session HttpOnly Signée   │  ──> Jeton HMAC-SHA256 (Cookie 'ccb_session' avec isAdmin=true)
└─────────────┬─────────────┘
              │
              ▼
┌───────────────────────────┐
│  Accès /admin déverrouillé│  ──> Middleware & API routes autorisés
└───────────────────────────┘
```

---

## 2. Critères d'Éligibilité Administrateur

Un utilisateur est automatiquement reconnu comme administrateur s'il remplit **au moins l'une des deux conditions suivantes** (défini dans [`app/utils/auth.ts`](/app/utils/auth.ts)) :

### A. Rôles autorisés dans la base de données
Dans la table des membres (`members`), la propriété `role` (tableau de chaînes) contient l'un des rôles suivants (nom entier, insensible à la casse et aux accents ; « Aide administratif » n'en est pas un) :
- `Admin` ou `admin`
- `President` ou `president`
- `Vice-Président` (mêmes droits que le Président)
- `WebMaster` ou `webmaster`

### B. Adresses emails privilégiées
Configurées via les variables d'environnement serveur `ADMIN_EMAILS` et `OWNER_EMAILS` (ex. `admin@blanmont.be`).

---

## 3. Guide Pas-à-Pas : Créer et Connecter un Nouvel Administrateur

### Étape 1 : Création de la fiche membre avec rôle Admin
1. Un administrateur existant se connecte sur le site et se rend sur **`/admin/members/new`**.
2. Renseignez les informations :
   - **Nom complet** *(ex: Jean Dupont)*
   - **Adresse email** *(ex: jean.dupont@exemple.be)*
   - **Rôles** : Cochez la case **`Admin`** (ou **`President`** / **`WebMaster`**).
3. Cliquez sur **Créer le membre**. Une adresse déjà portée par un autre membre est refusée : deux fiches sur une même adresse feraient entrer l'un dans le compte de l'autre.

---

### Étape 2 : Définition du mot de passe initial

L'**adresse email de la fiche membre est l'identifiant de connexion**. Sans email dans la fiche, pas de connexion possible.

Créer la fiche n'envoie **aucun email** au membre. Prévenez-le avec **« Inviter à se connecter »** : dans le message qui suit la création, sur sa fiche (`/admin/members/[id]/edit`) ou sur son bulletin (`/admin/affiliations/[id]`). Votre messagerie s'ouvre avec le texte prêt : le lien vers « 1re connexion », l'adresse à taper et la marche à suivre. Code : `app/lib/auth/member-invitation.ts`.

#### Méthode A — Lien par email *(recommandé)*
1. Le membre ouvre **`/login`**, onglet **« 1ère connexion »** (ou « Oublié ? »), et saisit l'adresse de sa fiche.
2. Le serveur prépare son compte de connexion (créé s'il n'existe pas, déplacé sur la nouvelle adresse si un admin a changé l'email de la fiche, relié à la fiche) puis envoie l'email « choisir votre mot de passe ». Le site l'envoie lui-même dès qu'un serveur d'envoi est configuré ; sinon, ou si cet envoi échoue, c'est Firebase qui l'envoie.
3. Expéditeur : l'adresse `MAIL_FROM` du site. Quand c'est Firebase qui envoie, celle réglée dans sa console (Authentication → Templates → SMTP settings), et la page de connexion n'en affiche aucune. L'email arrive en général en moins de 2 minutes ; **il tombe souvent dans les spams** (Hotmail/Outlook, Proximus/Skynet, Telenet).
4. La page de connexion passe à l'écran **« Regardez vos e-mails »** : l'expéditeur à chercher, le dossier des spams, et un bouton pour renvoyer l'e-mail après une minute.
5. Le membre clique sur le lien, choisit son mot de passe, et arrive sur la page qu'il voulait ouvrir au départ (le sondage par exemple). Avec l'email du site, il est connecté directement. Avec celui de Firebase, il revient d'abord à la page de connexion, qui lui dit que son mot de passe est enregistré.

Après deux connexions refusées, la page de connexion propose elle-même d'envoyer ce lien, ou d'écrire au club.

Le site envoie au plus un lien par minute et cinq par heure à la même adresse. Si l'envoi échoue aussi chez Firebase (quota, panne), le membre voit un message d'erreur au lieu d'un faux « c'est parti », et l'échec est journalisé (`auth:activation_email_failed`, page Journal d'activité).

#### Méthode B — Mot de passe donné par un responsable *(si l'email n'arrive pas)*
1. **`/admin/members`** → le membre → **Réinitialiser le mot de passe** (`/admin/members/[id]/reset-password`).
2. La page affiche l'**identifiant de connexion** (l'email de la fiche). Saisissez un mot de passe temporaire (6 caractères minimum) et validez.
3. Ça marche même si le membre ne s'est **jamais** connecté : le compte est créé et relié à la fiche. L'écran de confirmation rappelle l'email à transmettre avec le mot de passe.
4. Refus possibles : fiche sans email (ajoutez-le), adresse déjà utilisée par la fiche d'un autre membre (un email = un seul compte, donnez une adresse personnelle), compte du propriétaire du site (lui seul peut le changer).

#### Savoir ce qui ne marche pas

Le Journal d'activité (`/admin/logs`) a une catégorie **« Technique »**. Elle note :

| Ligne | Ce qui s'est passé |
|---|---|
| « Page d'erreur affichée » | Le membre a vu « Une interruption est survenue », ou l'équivalent du back-office |
| « Message d'erreur affiché » | Le site a répondu que l'action n'a pas marché ; la ligne cite le message lu |
| « Erreur du navigateur » | Une erreur que le membre n'a pas forcément vue, par exemple un bouton sans effet |
| « Erreur du serveur » | La raison technique. Son `digest` est le « Code d'incident » que la page d'erreur affiche au membre |

Le détail d'une ligne donne la page, l'appareil et la version du site. Les adresses e-mail et les codes sont retirés des messages. La même erreur d'une même personne n'est notée qu'une fois par dix minutes, et la catégorie s'arrête à 200 lignes par heure. Un rapport qui ne peut pas partir (connexion coupée) part avec la page suivante du même onglet.

#### Savoir qui est bloqué

Le tableau de bord (`/admin`, administrateurs) montre **« Bloqués à la connexion »** quand, sur les 30 derniers jours, un membre a demandé un lien ou s'est fait refuser trois fois, sans jamais réussir à se connecter depuis. Il apparaît une demi-heure après son dernier essai, et disparaît dès qu'il se connecte ou qu'un responsable lui donne un mot de passe. Le bouton à côté de son nom ouvre la méthode B. Code : `app/lib/auth/blocked-access.ts`, lu dans le journal d'activité.

#### Changer son mot de passe une fois connecté
Sur **`/profile`**, carte **« Mot de passe »** : le membre tape l'actuel puis le nouveau, sans email ni page extérieure. Ses autres appareils sont déconnectés, celui-ci reste connecté. S'il a oublié l'actuel, un lien part à son adresse (méthode A). Code : `changePasswordAction` dans `app/actions/auth.ts`.

#### Messages de la page de connexion

| Message | Cause | Que faire |
| :--- | :--- | :--- |
| « Email ou mot de passe incorrect » | Mauvais mot de passe, ou adresse différente de celle de la fiche | Vérifier l'adresse ; sinon « 1ère connexion » ou méthode B |
| « Trop de tentatives » | Firebase bloque le compte quelques minutes après plusieurs échecs | Attendre, ou définir un nouveau mot de passe (méthode A ou B) : cela débloque tout de suite |
| « …n'est relié à aucune fiche membre » | Le mot de passe est bon mais aucune fiche n'a cet email | Corriger l'email de la fiche, puis méthode B |

#### Réglages Firebase (console, propriétaire du projet)
- **Authentication → Settings → Authorized domains** : ajouter `blanmont.nicode.eu` (et `cyclo-blanmont.be`, `www.cyclo-blanmont.be` au passage de domaine). Sans cela, le lien de l'email ouvre la page de Firebase au lieu de revenir sur le site (l'email part quand même).
- **Authentication → Templates → Password reset** : langue française. Ce modèle ne sert que si Firebase envoie l'email. « Customize action URL » est refusé par Google pour ce projet, dans la console comme par l'API (`EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED`, constaté le 01/01/2027) : le lien de cet email-là ouvre la page de Firebase, puis revient à la page de connexion.

#### Envoi par le site (serveur, propriétaire du projet)
Avec `SMTP_HOST` et `MAIL_FROM` ([docs/database.md](database.md) §2), le lien ouvre `/auth/action` sur le site : le membre y choisit son mot de passe et est connecté directement. L'adresse du lien vient de `NEXT_PUBLIC_SITE_URL`. Cet email part au membre seul, sans copie à l'adresse de réponse du club. Laissez le suivi des clics désactivé chez le fournisseur : il réécrit le lien.

Les réglages de Resend, du DNS et de Firebase, la liste de tous les emails et la marche à suivre quand un email n'arrive pas : [docs/emails.md](emails.md).

---

### Étape 3 : Première Connexion à l'Administration
1. Le nouvel utilisateur se rend sur **`/login`**.
2. Il renseigne son **email** et son **mot de passe**.
3. Lors de la validation :
   - Le serveur génère un cookie de session HttpOnly (`ccb_session`) contenant le flag `isAdmin: true`.
   - Le bouton **Administration** apparaît dans la barre de navigation supérieure et dans le menu utilisateur.
4. L'administrateur peut accéder directement au tableau de bord complet sur **`/admin`**.

---

## 4. Promouvoir un Membre Existant au Rang d'Admin

Si la personne fait déjà partie des membres du club :
1. Rendez-vous sur **`/admin/members`**.
2. Recherchez le membre dans la liste et cliquez sur **Modifier** (`/admin/members/[id]/edit`).
3. Dans la section **Rôles**, cochez **`Admin`**.
4. Cliquez sur **Mettre à jour**.
5. *À sa prochaine connexion (ou après reconnexion s'il était déjà connecté), il aura instantanément accès à `/admin`.*

---

## 5. Modules d'Administration Disponibles

Une fois connecté, le nouvel administrateur a accès à tous les modules de gestion :

| Module | URL | Description & Fonctions |
| :--- | :--- | :--- |
| **Tableau de Bord** | `/admin` | Vue globale, alertes et statistiques en temps réel. Personnalisable par chaque administrateur (voir ci-dessous). |
| **Sondages Weekend** | `/admin/sondages` | Création des sondages hebdomadaires, suivi des allures et présences. |
| **Membres** | `/admin/members` | Gestion des adhérents, attribution des rôles, réinitialisation de mots de passe, import CSV. |
| **Articles & Blog** | `/admin/blog` | Rédaction et publication d'articles avec photos et mise en avant. |
| **Boutique Équipements** | `/admin/equipements` | Gestion des maillots, cuissards et équipements officiels. |
| **Challenge Carré Vert** | `/admin/carre-vert` | Pointage des présences et synchronisation du classement annuel. |
| **Traces GPS** *(interne)* | `/admin/traces` | Gestion de la bibliothèque GPX, profils altimétriques et liens Komoot. Le **planificateur** (`/admin/traces/planificateur`) trace un parcours ou modifie celui du catalogue (glisser le tracé lui-même ou un point numéroté, ajouter ou retirer un point ; Ctrl+Z annule, Ctrl+Y rétablit, et l’historique sur la carte ramène à n’importe quelle étape de la session ; un bouton de la carte passe en plein écran), y place les arrêts (eau, ravitaillement, pause café) et en propose le long du tracé selon l’heure de passage. |

### Apprendre l'administration : « Le Brevet du comité »

**`/admin/brevet`** apprend tout le back-office en le faisant : 24 étapes de deux à quatre minutes, une par page du menu, puis une épreuve et un diplôme. Les gestes se font dans les vrais écrans, sur un **club inventé** : rien n'est envoyé, rien n'est enregistré au club.

- Chaque officier reçoit les étapes des pages que son rôle ouvre.
- Pour y aller : l'invitation du tableau de bord, « S'entraîner sur cette page » à côté du titre d'une page, ou Ctrl + K.
- « Comment faire… » donne la réponse courte le jour où on en a besoin, sur la page du Brevet et dans Ctrl + K.
- Les administrateurs y voient où en est chaque officier.

Fonctionnement et tests : [brevet.md](brevet.md).

### Personnaliser le tableau de bord

Bouton **Personnaliser** dans l'en-tête du Quartier Général (`/admin`) :

- **Vos boutons** : choisir les boutons d'accès rapide de l'en-tête (jusqu'à 12, parmi toutes les rubriques et les actions « Nouvel article », « Nouvelle sortie », « Prochain sondage »…), les remettre dans l'ordre (glisser par la poignée ou flèches), les retirer.
- **Sections** : glisser chaque section par sa poignée (ou flèches et menu « Emplacement » : bandeau du haut, colonne principale, colonne latérale), et la masquer avec son interrupteur.
- **Réinitialiser** revient à la disposition par défaut, avec « Annuler » pendant quelques secondes.

La disposition est propre à chaque administrateur et enregistrée automatiquement (`admin-dashboard-layouts/{memberId}`, écrite par le serveur seulement ; copie sur l'appareil si la base est injoignable). Code : `app/admin/lib/dashboard-layout.ts` (modèle), `app/admin/components/dashboard/` (interface).

### Accès délégués par rôle

Les autres rôles du club (Capitaine de Route, Trésorier, Secrétaire, Membre) n'ouvrent que les sections cochées pour leur rôle sur **`/admin/acces`** (page réservée aux administrateurs ; spécification : [admin-rbac.md](admin-rbac.md)). Seul un administrateur peut attribuer des rôles. Les **Paramètres** (`/admin/settings`) sont réservés au propriétaire du site (variable serveur `OWNER_EMAILS`, comparée à l'e-mail de connexion vérifié par Firebase).

### Voir le site en tant qu'un membre (simulation)

Sur **`/admin/acces`**, bloc **« Voir en tant que… »** (administrateurs uniquement) : cherchez un membre par nom ou rôle, puis **Voir en tant que**, ou **Voir en visiteur non connecté**.

- Tout le site applique alors **exactement** les droits de ce membre : menus, pages, sections de l'administration, actions. Un refus est un vrai refus.
- **Rien n'est enregistré** : une action autorisée répond « Simulation : rien n'a été enregistré. » (aucun e-mail, notification ou envoi d'image non plus).
- Un bandeau en bas de chaque page rappelle qui est simulé ; **Quitter la simulation** vous rend votre compte. La simulation s'arrête aussi à la déconnexion et après 2 heures.
- Le propriétaire du site ne peut pas être simulé, et les Paramètres restent fermés pendant une simulation.
- Début et fin de chaque simulation sont notés dans le Journal d'activité (catégorie Administration).

### Export et import CSV des membres

Sur `/admin/members` (section `members`) : **Exporter CSV** télécharge les membres affichés (recherche et filtre appliqués) en CSV UTF-8 avec BOM, séparateur **« ; »** (celui d'Excel en français/belge), colonnes fixes `ID ; Nom ; Prénom ; Email ; Téléphone ; Groupe ; Cotisation 2026 ; Cotisation payée le ; Licence FFBC ; Strava ID ; Contact ICE ; Téléphone ICE ; Lien ICE ; Bio`. Ni rôles, ni compte de connexion, ni mots de passe, jetons ou photos. Une cellule qui commence par `= + - @`, tabulation ou retour chariot reçoit une apostrophe (anti-injection de formule), retirée à l'import.

**Importer CSV** (« ; » ou « , », max. 1 000 lignes / 500 Ko) : aperçu puis confirmation ; le serveur refait tout le contrôle à la confirmation (`app/admin/members/actions.ts`, `app/lib/members-csv.ts`). Une ligne met à jour le membre de même ID, sinon de même email (sans tenir compte de la casse), sinon crée un membre simple (`Member`). Colonne absente = champ inchangé ; cellule vide = champ effacé. Les colonnes de rôles ou d'accès sont ignorées ; un rôle délégué subit les mêmes refus qu'à l'édition (compte admin, email d'un responsable). Nom et Prénom sont deux colonnes : une ligne qui les modifie met à jour le nom d’affichage « Prénom Nom » en même temps ; un fichier avec « Nom » mais sans « Prénom » (ancien export, où « Nom » contenait le nom complet) est refusé, il faut exporter à nouveau. Un export réimporté tel quel ne change rien.

---

## 5b. Retours visuels (capture d'écran + annotation)

Réglage : **Admin → Paramètres → Retours & captures d'écran** (propriétaire du site uniquement).

- **Interrupteur** : active ou coupe l'outil. Coupé, aucun code de retour n'est chargé chez les utilisateurs.
- **Qui voit le bouton** : administrateurs (test), membres connectés, ou tout le monde.
- Les utilisateurs cliquent sur « Donner un avis », annotent la capture (flèche, cadre, crayon, flou) et envoient. Chaque retour devient une **issue GitHub** (label `visual-feedback`) ; la capture est commitée sur la branche `feedback-assets` (aucun déploiement déclenché).
- Le dépôt cible est **public** par défaut : l'utilisateur doit cocher qu'aucune donnée personnelle n'apparaît. Pour un dépôt privé, définir `GITHUB_FEEDBACK_REPO`.
- Jeton GitHub : variable serveur `GITHUB_FEEDBACK_TOKEN` (prioritaire) ou, à défaut, jeton collé dans **Paramètres → Retours → Connexion GitHub** (testé auprès de GitHub, droits d'écriture **Contents** et **Issues** compris, chiffré avec `SESSION_SECRET` avant stockage dans RTDB `/visual-feedback-secret`, jamais renvoyé au navigateur ; changer `SESSION_SECRET` oblige à le recoller). Sans jeton, la carte l'indique et les envois échouent. « Envoi impossible pour le moment » avec un jeton enregistré : chercher `GitHub upload failed` dans les logs du serveur ; `403` = le jeton n'a pas (ou plus) ces droits d'écriture.
- Coupure d'urgence sans code : `NEXT_PUBLIC_FEEDBACK_ENABLED=false` puis redéploiement.
- **Lire et traiter les retours** : page **Retours visuels** (`/admin/retours` pour les admins, `/retours` pour les responsables du club : Président, Trésorier, Secrétaire, Capitaine de Route, Admin ; jamais les simples membres). Onglets À traiter / Résolu / Écarté avec compteurs, recherche, filtres type et priorité, fiche détaillée (capture, contexte, échanges) et flèches ← → pour enchaîner. Le bouton « +1 » de la fiche ajoute ou retire votre vote (un par personne, stocké dans RTDB `/visual-feedback-votes`) ; le nombre de votes s'affiche sur chaque carte et le tri « Plus votés » les classe. « Marquer résolu » / « Écarter » / « Rouvrir » ferment ou rouvrent l'issue GitHub et y signent l'action (prénom + rôle). Les issues restent aussi accessibles via `gh issue list --label visual-feedback`.

## 6. Dépannage & Bonnes Pratiques

- **Le membre se connecte mais est redirigé vers `/login` lorsqu'il clique sur `/admin` :**  
  Le membre était déjà connecté avant que le rôle Admin ne lui soit attribué. Il lui suffit de se déconnecter puis de se reconnecter pour rafraîchir son jeton de session `ccb_session`.
- **Erreur "Aucun compte membre n’est associé à cette adresse email" lors de la réinitialisation :**  
  Vérifiez que l'email renseigné dans `/admin/members` correspond exactement à celui saisi.
- **Sécurité des sessions :**  
  Les jetons de session sont chiffrés en HMAC-SHA256 avec une validité de 14 jours.
