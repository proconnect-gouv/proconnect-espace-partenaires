# ⚙️ Créer et modifier un client OIDC

Un client OIDC est la configuration que ProConnect détient pour votre service : un `client_id` (identifieur unique), un `client_secret` (votre clé secrète). Cette page explique comment le créer et comment modifier sa configuration, selon l'environnement.

> [!IMPORTANT]
> Chaque environnement a ses propres clients OIDC, et ils ne communiquent pas entre eux : un client d'intégration sur Internet ne fonctionne ni en production sur Internet, ni sur le RIE. Une modification faite dans un environnement n'a aucun effet sur les autres ; elle doit être demandée pour chacun des environnements concernés.

## 1. Intégration sur Internet

Tout se fait en auto-service sur [votre espace partenaires](/apps), sans délai de traitement.

- **Créer** : « Créer une application » vous donne immédiatement un `client_id` et un `client_secret` d'intégration.
- **Modifier** : depuis la page de votre application, vous changez son nom, ses URLs de redirection (`redirect_uris`), ses URLs de déconnexion (`post_logout_redirect_uris`), ses algorithmes de signature de l'`id_token` et du `user_info`, et les personnes collaboratrices qui y ont accès.
- **Supprimer** : depuis la même page, en bas.

> [!TIP]
> Ajoutez une liste exhaustive de personnes collaboratrices de votre configuration pour éviter toute mauvaise surprise en cas de départ ou de changement de prestataire. Si plus personne n'a accès à la configuration, nous vous invitons à en recréer une.

> [!IMPORTANT]
> Certains éléments comme les scopes ne sont pas configurables depuis l'espace partenaires. Pour les demander, le mieux est de nous contacter directement à [support.partenaires@mail.proconnect.gouv.fr](mailto:support.partenaires@mail.proconnect.gouv.fr).

## 2. Production sur Internet

Les clients OIDC de production ne sont pas gérés depuis l'espace partenaires : il n'est donc pas possible de les voir ou de les configurer depuis l'espace partenaire. L'équipe ProConnect fera des copier-coller manuels depuis des ordinateurs habilités sécurisés, dans une application admin sous haute protection. Ce n'est pratique pour personne, mais le bon côté des choses est que votre configuration sera sécurisée.

> [!TIP]
> Pour les demandes, nous passons par Démarche-Numérique, qui est un excellent outil souverain de formulaires. Cela donne une impression de formulaire CERFA officiel, mais c'est avant tout une méthode pour échanger des `redirect_uris` contre des `client_id`. L'outil Démarche-Numérique est pratique pour nos copier-coller manuels dans l'interface admin.

### 2.1. Création de votre configuration

Pour créer votre client OIDC, nous vous invitons à remplir ce formulaire : [formulaire de demande de création](https://www.demarches-simplifiees.fr/commencer/demande-creation-fs-fca). Vous recevez votre `client_id` et votre `client_secret` de production dans les **5 jours ouvrés** après complétude.

### 2.2. Modification d'une configuration existante

Vous pouvez à tout moment identifier une configuration d'un Client OIDC sur notre [base des Fournisseurs de Service ProConnect](https://grist.numerique.gouv.fr/o/proconnect/gNkPzdjPZnv8/ProConnect-Configuration-des-FI-et-FS).

Pour modifier votre configuration existante (`redirect_uris`, `post_logout_redirect_uris`, algorithmes, scopes), voici le formulaire : [formulaire de demande de modification](https://www.demarches-simplifiees.fr/commencer/demande-de-modification-d-un-fournisseur-de-service).

## 3. Le cas du RIE

L'espace partenaires n'est pas disponible sur le RIE : vos clients OIDC d'intégration et de production y sont créés et modifiés par formulaire aussi. La procédure est détaillée sur [la page dédiée aux identifiants sur le RIE](./obtenir_cles_rie.md), et les autres différences entre Internet et RIE sur [la page des exceptions RIE](./fs_RIE.md).
