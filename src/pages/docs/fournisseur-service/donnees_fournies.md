# En tant que Fournisseur de Service, quelles sont les données que je peux récupérer par ProConnect sur les pros ?

Les données sont fournies par les Fournisseurs d'Identité aux Fournisseurs de Services, via ProConnect, conformément à l'habilitation obtenue via [datapass.api.gouv.fr](https://datapass.api.gouv.fr), et le choix des données réalisé par le Fournisseur de Services dans cette demande.

## 1. Les données fournies directement par les Fournisseurs d'Identité

Ces données sont **systématiquement** transmises par les Fournisseurs d'Identité via ProConnect. Elles permettent d'identifier un utilisateur.

| Scope      | Obligatoire | Description                                              | Format                          |
| ---------- | ----------- | -------------------------------------------------------- | ------------------------------- |
| given_name | oui         | Prénoms séparés par des espaces (standard OpenIDConnect) | UTF-8 (standard OpenIDConnect)  |
| usual_name | oui         | Nom de famille d'usage (par défaut = family_name)        | UTF-8                           |
| email      | oui         | Adresse courriel                                         | UTF-8 (standard OpenIDConnect)  |
| uid        | oui         | Identifiant de l'utilisateur auprès du FI (voir 2.1)     | String (standard OpenIDConnect) |
| siret      | oui         | Identifiant d'établissement                              | string, 14 chiffres sans espace |

## 2. Les données enrichies par ProConnect

Ces données sont enrichies par ProConnect lui-même et sont **systématiquement** calculées, indépendamment du Fournisseur d'Identité utilisé.

| Scope              | Renvoyées systématiquement | Description                                                                                                                | Format |
| ------------------ | -------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------ |
| sub                | Oui                        | Identifiant unique de l'utilisateur, calculé par ProConnect (voir la section 2.1)                                          | String |
| idp_id             | Oui                        | Fournisseur d'Identité utilisé par l'utilisateur pour s'authentifier (plus de détails [ici](./connaitre-le-fi-utilise.md)) | String |
| organization_label | Oui                        | Nom d'affichage de l'organisation rattachée à l'utilisateur (plus de détails [ici](./organization_label.md))               | String |
| roles              | Non                        | Indique les rôles éventuels de l'utilisateur (plus de détails [ici](./roles.md))                                           | Array  |

### 2.1. Les champs `sub` et `uid`

ProConnect transmet systématiquement au Fournisseur de Services un identifiant unique pour chaque agent (le `sub`) : cet identifiant est spécifique **à chaque Fournisseur d'Identité**. Il est recommandé de l'utiliser pour effectuer la réconciliation d'identité.

![schéma de reconciliation d'identité par le sub](/images/docs/reconciliation-sub.png)

Le `sub` et le `uid` identifient tous deux l'utilisateur, mais le `sub` est calculé par ProConnect (hash, garanti unique tous FI confondus) alors que le `uid` est transmis tel quel par le FI (unique seulement au sein de ce FI). Utilisez le `sub` pour la réconciliation ; [le point de vue FI sur ces deux champs](../fournisseur-identite/configuration.md) donne le détail du calcul.

## 3. Les données complémentaires

Ces données dépendent des Fournisseurs d'Identité et peuvent varier fortement d'un Fournisseur d'Identité à l'autre. Elles ne sont pas automatiquement autorisées par ProConnect. Pour plus de détails, n'hésitez pas à contacter le Fournisseur d'Identité sur ces données.

| Scope                | Obligatoire | Description                                                                                         | Format                                                     |
| -------------------- | ----------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| phone                | Non         | Téléphone de contact                                                                                | Format non normé                                           |
| custom               | Non         | Champ avec données spécifiques au Fournisseur d'Identité (plus de détails [ici](./custom-scope.md)) | JSON                                                       |
| organizational_unit  | Non         | Ministère/Direction/Service d'affectation                                                           | UTF8                                                       |
| belonging_population | Non         | Population d'appartenance                                                                           | string, Exemple: agent, prestataire, partenaire, stagiaire |
| chorusdt             | Non         | Entité ministérielle/Matricule Agent                                                                | string                                                     |

> [!WARNING]
> Les scopes de ces données ne sont pas dans la configuration de base ProConnect et il faudra les [demander à ProConnect](mailto:support.partenaires@mail.proconnect.gouv.fr) pour y avoir accès. En production, cette demande passe par le formulaire de modification : voir [créer et modifier un client OIDC](./creer-et-modifier-un-client-oidc.md).

## 5. La liste des scopes disponibles lors de l'étape d'authentification ProConnect

ProConnect a étendu le mécanisme de scopes pour qu'il soit plus modulaire.

- Un seul scope est obligatoire : openid. Il permet de récupérer le sub (identifiant unique technique) de l'utilisateur.
- Il est possible de combiner plusieurs scopes de son choix pour récupérer seulement les informations dont a besoin le FS.

Pour la correspondance détaillée entre scopes et claims, consultez [la documentation dédiée](./scope-claims.md).

## 6. Le cas du SIRET

Le SIRET renvoyé permet d'identifier la structure de travail de la personne qui se connecte. Si cette structure est privée, la [certification dirigeant](../metier/certification-dirigeant.md) permet de garantir de parler à une personne capable de représenter l'organisation privée.
