import { fr } from "@codegouvfr/react-dsfr";
import { Badge } from "@codegouvfr/react-dsfr/Badge";
import { Breadcrumb } from "@codegouvfr/react-dsfr/Breadcrumb";
import Button from "@codegouvfr/react-dsfr/Button";
import { Input } from "@codegouvfr/react-dsfr/Input";
import { createModal } from "@codegouvfr/react-dsfr/Modal";
import { Select } from "@codegouvfr/react-dsfr/Select";
import debounce from "debounce";
import { GetServerSideProps } from "next";
import Link from "next/link";
import { useRouter } from "next/router";
import { useCallback, useMemo, useState } from "react";
import { SideMenu } from "../../components/AppSideMenu";
import { CopyableField } from "../../components/CopyableField";
import { EditableList } from "../../components/EditableList";
import { MaintenanceBanner } from "../../components/MaintenanceBanner";
import { NotificationsContainer } from "../../components/NotificationsContainer";
import { ServiceUnavailableAlert } from "../../components/ServiceUnavailableAlert";
import {
  OidcClient,
  OidcClientNotFoundError,
  ProconnectSessionExpiredError,
  apiPartenairesClient,
} from "../../lib/api-partenaires";
import { logger } from "../../lib/log";
import { getSessionUser } from "../../lib/session";
import { SESSION_EXPIRED_LOGIN_URL } from "../../lib/session-expired";

export const getServerSideProps: GetServerSideProps<AppDetailPageProps> = async (context) => {
  const user = await getSessionUser(context.req, context.res);
  if (!user) {
    return { redirect: { destination: "/login", permanent: false } };
  }

  const { id } = context.params as { id: string };

  const isYourApplicationsServiceDisabled =
    process.env.IS_YOUR_APPLICATIONS_SERVICE_DISABLED === "true";

  try {
    const app = await apiPartenairesClient.getOidcClient(id, user);
    return {
      props: {
        app,
        isYourApplicationsServiceDisabled,
        kind: "loaded",
        userEmail: user.email,
      },
    };
  } catch (error) {
    if (error instanceof ProconnectSessionExpiredError) {
      return { redirect: { destination: SESSION_EXPIRED_LOGIN_URL, permanent: false } };
    }
    if (error instanceof OidcClientNotFoundError) {
      return { notFound: true };
    }
    logger.error("Failed to load app:", error);
    return { props: { isYourApplicationsServiceDisabled, kind: "load_failed" } };
  }
};

const SIGNATURE_ALGORITHMS = [
  {
    label: "RS256 (RSA + SHA256) - Recommandé",
    value: "RS256",
  },
  {
    label: "ES256 (EC + SHA256) - Recommandé",
    value: "ES256",
  },
  {
    label: "HS256 (HMAC + SHA256) - Non recommandé",
    value: "HS256",
  },
] as const;

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;
const URL_PATTERN = /^https?:\/\/[^/].+$/;

const deleteModal = createModal({
  id: "delete-app-modal",
  isOpenedByDefault: false,
});

type AppDetailPageProps = { isYourApplicationsServiceDisabled: boolean } & (
  | { app: OidcClient; kind: "loaded"; userEmail: string }
  | { kind: "load_failed" }
);

export default function AppDetailPage(props: AppDetailPageProps) {
  if (props.isYourApplicationsServiceDisabled) {
    return <MaintenanceBanner />;
  }

  if (props.kind === "load_failed") {
    return (
      <ServiceUnavailableAlert
        subject="votre application"
        title="Votre application est momentanément indisponible"
      />
    );
  }

  return <AppDetail app={props.app} userEmail={props.userEmail} />;
}

function AppDetail({ app, userEmail }: { app: OidcClient; userEmail: string }) {
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [data, setData] = useState(app);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [idTokenSignatureAlg, setIdTokenSignatureAlg] = useState(data.id_token_signed_response_alg);
  const [userInfoSignatureAlg, setUserInfoSignatureAlg] = useState(
    data.userinfo_signed_response_alg || "",
  );

  const handleSave = useCallback(
    async (updates: Partial<OidcClient>) => {
      try {
        const response = await fetch(`/api/apps/${data._id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updates),
        });

        if (response.status === 401) {
          window.location.href = SESSION_EXPIRED_LOGIN_URL;
          return;
        }
        if (!response.ok) {
          throw new Error("Failed to update app");
        }

        // const updated = await response.json();

        // Temporary workaround to get the updated app with clean fields
        const response_after_update = await fetch(`/api/apps/${data._id}`);
        const updated = await response_after_update.json();

        setData(updated);
        setSaveSuccess(true);
        setSaveError(null);

        // Auto-hide success message after 2 seconds
        setTimeout(() => setSaveSuccess(false), 2000);
      } catch (error) {
        console.error("Failed to update app:", error);
        setSaveError("Failed to update app");
        setSaveSuccess(false);
      }
    },
    [data._id],
  );

  const handleDelete = async () => {
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const response = await fetch(`/api/apps/${data._id}`, {
        method: "DELETE",
      });

      if (response.status === 401) {
        window.location.href = SESSION_EXPIRED_LOGIN_URL;
        return;
      }
      if (!response.ok) {
        throw new Error("Failed to delete app");
      }

      router.push("/apps");
    } catch (error) {
      console.error("Failed to delete app:", error);
      setDeleteError("La suppression a échoué. Veuillez réessayer.");
      setIsDeleting(false);
    }
  };

  // Create a memoized debounced save function
  const debouncedSave = useMemo(
    () => debounce((updates: Partial<OidcClient>) => handleSave(updates), 2000),
    [handleSave],
  );

  const handleUpdate = (updates: Partial<OidcClient>) => {
    setData((prev) => ({
      ...prev,
      ...updates,
    }));

    if ("name" in updates) {
      // For name, use debounced save
      debouncedSave(updates);
    } else {
      // For items that are updated on button click, save immediately
      handleSave(updates);
    }
  };

  const handleIdTokenSignatureAlgChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newAlg = e.target.value;
    setIdTokenSignatureAlg(newAlg);

    try {
      handleUpdate({
        id_token_signed_response_alg: newAlg,
      });
    } catch (error) {
      console.error("Error updating id token signature algorithm:", error);
      setSaveError("Failed to update id token signature algorithm");
    }
  };

  const handleUserInfoSignatureAlgChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newAlg = e.target.value;
    setUserInfoSignatureAlg(newAlg);

    try {
      handleUpdate({
        userinfo_signed_response_alg: newAlg || null,
      });
    } catch (error) {
      console.error("Error updating user-info signature algorithm:", error);
      setSaveError("Failed to update user-info signature algorithm");
    }
  };

  return (
    <>
      <div className={fr.cx("fr-container")}>
        <div className={fr.cx("fr-grid-row", "fr-grid-row--gutters")}>
          <SideMenu />

          <div
            className={fr.cx("fr-col-12", "fr-col-md-8", "fr-pb-12v", "fr-pt-0", "fr-pt-md-12v")}
          >
            <Breadcrumb
              currentPageLabel={data.name}
              segments={[{ label: "Applications", linkProps: { href: "/apps" } }]}
            />

            <div className={fr.cx("fr-mb-4w")}>
              <div className={fr.cx("fr-col")}>
                <h1 className={fr.cx("fr-h2")}>Gestion de votre Fournisseur de Service</h1>
              </div>
              <div>
                <ul className={fr.cx("fr-badges-group")}>
                  <li>
                    <Badge severity="info">EN TEST</Badge>
                  </li>
                  <li>
                    <Badge severity={app.active ? "success" : "error"}>
                      {app.active ? "Actif" : "Inactif"}
                    </Badge>
                  </li>
                </ul>
              </div>
            </div>

            <div className={fr.cx("fr-mb-12v")}>
              <Input
                className={fr.cx("fr-col-md-7")}
                state={data.name === "" ? "error" : "default"}
                stateRelatedMessage="Nom de projet obligatoire"
                label="Nom de l&rsquo;application"
                nativeInputProps={{
                  type: "text",
                  placeholder: "Test - date",
                  onChange: (e) => handleUpdate({ name: e.target.value }),
                  required: true,
                  value: data.name,
                }}
              />
            </div>

            <div id="cles" className={fr.cx("fr-mb-12v")}>
              <h2 className={fr.cx("fr-h3")}>Clés d&rsquo;API</h2>
              <div className={fr.cx("fr-grid-row", "fr-grid-row--gutters")}>
                <div className={fr.cx("fr-col-12")}>
                  <CopyableField label="Client ID" value={data.key || ""} />
                </div>
                <div className={fr.cx("fr-col-12", "fr-mt-2w")}>
                  <CopyableField label="Client Secret" value={data.client_secret || ""} />
                </div>
              </div>
            </div>

            <div id="urls">
              <EditableList
                items={data.redirect_uris}
                onUpdate={(redirect_uris) => handleUpdate({ redirect_uris })}
                title="Configuration des URLs de redirection"
                description="Saisissez l’adresse des pages sur lesquelles vos utilisateurs seront redirigés après leur authentification sur ProConnect."
                label="URL de la page de redirection :"
                placeholder="https://example.com"
                inputValidationErrorMessage="L'URL doit commencer par https:// ou http:// et contenir un nom de domaine"
                validateInput={(input) => URL_PATTERN.test(input)}
                tableTitle="URLs configurées"
              />
            </div>

            <div id="urls-deconnexion">
              <EditableList
                items={data.post_logout_redirect_uris}
                onUpdate={(post_logout_redirect_uris) =>
                  handleUpdate({ post_logout_redirect_uris })
                }
                title="Configuration des URLs de déconnexion"
                description="Saisissez l’adresse des pages sur lesquelles vos utilisateurs seront redirigés après leur déconnexion."
                label="URL de la page de déconnexion :"
                placeholder="https://example.com"
                inputValidationErrorMessage="L'URL doit commencer par https:// ou http:// et contenir un nom de domaine"
                validateInput={(input) => URL_PATTERN.test(input)}
                tableTitle="URLs configurées"
              />
            </div>

            <div id="alg-id-token" className={fr.cx("fr-mb-12v")}>
              <h2 className={fr.cx("fr-h3")}>Algorithme de signature ID Token</h2>
              <p>
                L&rsquo;algorithme de signature est utilisé pour signer les jetons d&rsquo;identité.
              </p>
              <Select
                label="Algorithme de signature"
                hint="Algorithme utilisé pour signer les jetons d&rsquo;identité"
                nativeSelectProps={{
                  value: idTokenSignatureAlg,
                  onChange: handleIdTokenSignatureAlgChange,
                }}
              >
                {SIGNATURE_ALGORITHMS.map((alg) => (
                  <option key={alg.value} value={alg.value}>
                    {alg.label}
                  </option>
                ))}
              </Select>
            </div>
            <div id="alg-user-info" className={fr.cx("fr-mb-12v")}>
              <h2 className={fr.cx("fr-h3")}>Algorithme de signature user-info</h2>
              <p>
                L&rsquo;algorithme de signature est utilisé pour signer les informations
                utilisateur.
              </p>
              <Select
                label="Algorithme de signature user-info"
                hint="Algorithme utilisé pour signer les informations utilisateur"
                nativeSelectProps={{
                  value: userInfoSignatureAlg,
                  onChange: handleUserInfoSignatureAlgChange,
                }}
              >
                {SIGNATURE_ALGORITHMS.map((alg) => (
                  <option key={alg.value} value={alg.value}>
                    {alg.label}
                  </option>
                ))}
                <option value="" key="no-signature">
                  Aucun - Non recommandé
                </option>
              </Select>
            </div>

            <div id="collaborators" className={fr.cx("fr-mb-12v")}>
              <Badge className={fr.cx("fr-mb-3v")} severity="new" small>
                Nouvelle fonctionnalité
              </Badge>
              <EditableList
                items={data.collaborators}
                onUpdate={(collaborators) => handleUpdate({ collaborators })}
                title="Personnes collaboratrices"
                description="Saisissez les adresses des personnes que vous souhaitez autoriser à modifier votre application."
                label="Adresse e-mail :"
                placeholder="agent@example.com"
                inputValidationErrorMessage="Veuillez saisir une adresse e-mail valide."
                validateInput={(input) => EMAIL_PATTERN.test(input)}
                tableTitle="Liste des personnes collaboratrices"
                computeIsLineDeletable={(item) => item !== userEmail}
              />
            </div>

            <div id="production" className={fr.cx("fr-mb-12v")}>
              <h2 className={fr.cx("fr-h3")}>Passage en production</h2>
              <p>Cette application est encore en test.</p>
              <p>
                Pour connaître les étapes à suivre pour passer en production, veuillez{" "}
                <Link href="/docs/fournisseur-service" className={fr.cx("fr-link")}>
                  consulter la documentation
                </Link>
                .
              </p>
            </div>

            <div id="suppression" className={fr.cx("fr-mb-12v")}>
              <h2>Supprimer l&rsquo;application</h2>
              <p>
                Cette action est irréversible. Toutes les clés d&rsquo;API associées seront
                immédiatement invalidées.
              </p>
              <Button
                priority="secondary"
                iconId="fr-icon-delete-line"
                onClick={() => deleteModal.open()}
              >
                Supprimer cette application
              </Button>
            </div>
          </div>
        </div>
      </div>

      <deleteModal.Component
        title="Supprimer cette application ?"
        buttons={[
          {
            children: "Annuler",
            priority: "secondary",
          },
          {
            children: isDeleting ? "Suppression..." : "Supprimer définitivement",
            priority: "primary",
            onClick: handleDelete,
            disabled: isDeleting,
          },
        ]}
      >
        <p>
          Vous êtes sur le point de supprimer <strong>{data.name}</strong>. Cette action est
          irréversible : le Client ID, le Client Secret et toutes les URLs de redirection
          configurées seront définitivement perdus.
        </p>
      </deleteModal.Component>

      <NotificationsContainer
        error={saveError || deleteError}
        success={saveSuccess ? "Les modifications ont été enregistrées" : null}
        onErrorClose={() => {
          setSaveError(null);
          setDeleteError(null);
        }}
        onSuccessClose={() => setSaveSuccess(false)}
      />
    </>
  );
}
