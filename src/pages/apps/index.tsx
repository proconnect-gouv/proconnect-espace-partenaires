import { ClosableNotice } from "@/components/ClosableNotice";
import { fr } from "@codegouvfr/react-dsfr";
import { Badge } from "@codegouvfr/react-dsfr/Badge";
import { Button } from "@codegouvfr/react-dsfr/Button";
import { Card } from "@codegouvfr/react-dsfr/Card";
import { GetServerSideProps } from "next";
import { useState } from "react";
import { MaintenanceBanner } from "../../components/MaintenanceBanner";
import {
  OidcClient,
  ProconnectSessionExpiredError,
  apiPartenairesClient,
} from "../../lib/api-partenaires";
import { logger } from "../../lib/log";
import { getSessionUser } from "../../lib/session";
import { SESSION_EXPIRED_LOGIN_URL } from "../../lib/session-expired";

export const getServerSideProps: GetServerSideProps<AppsIndexProps> = async (context) => {
  const user = await getSessionUser(context.req, context.res);

  if (!user) {
    return {
      redirect: {
        destination: "/login",
        permanent: false,
      },
    };
  }

  const isYourApplicationsServiceDisabled =
    process.env.IS_YOUR_APPLICATIONS_SERVICE_DISABLED === "true";

  try {
    const apps = await apiPartenairesClient.listOidcClients(user);
    return { props: { apps, isYourApplicationsServiceDisabled, kind: "loaded" } };
  } catch (error) {
    if (error instanceof ProconnectSessionExpiredError) {
      return { redirect: { destination: SESSION_EXPIRED_LOGIN_URL, permanent: false } };
    }
    logger.error("Failed to list apps:", error);
    return { props: { isYourApplicationsServiceDisabled, kind: "list_failed" } };
  }
};

type AppsIndexProps = { isYourApplicationsServiceDisabled: boolean } & (
  | { apps: OidcClient[]; kind: "loaded" }
  | { kind: "list_failed" }
);

export default function AppsIndex(props: AppsIndexProps) {
  const [isCreating, setIsCreating] = useState(false);

  if (props.isYourApplicationsServiceDisabled) {
    return <MaintenanceBanner />;
  }

  if (props.kind === "list_failed") {
    return (
      <div className={fr.cx("fr-container", "fr-my-10w")}>
        <div className={fr.cx("fr-alert", "fr-alert--error")}>
          <h3 className={fr.cx("fr-alert__title")}>
            Vos applications sont momentanément indisponibles
          </h3>
          <p>
            Nous ne parvenons pas à récupérer la liste de vos applications. Réessayez dans quelques
            minutes. Si le problème persiste, écrivez-nous à{" "}
            <a href="mailto:support.partenaires@mail.proconnect.gouv.fr">
              support.partenaires@mail.proconnect.gouv.fr
            </a>
            .
          </p>
        </div>
      </div>
    );
  }

  const { apps } = props;

  const handleCreate = async () => {
    setIsCreating(true);
    try {
      const response = await fetch("/api/apps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (response.status === 401) {
        window.location.href = SESSION_EXPIRED_LOGIN_URL;
        return;
      }
      if (!response.ok) {
        throw new Error("Failed to create app");
      }

      const newApp = await response.json();
      window.location.href = `/apps/${newApp._id}`;
    } catch (error) {
      console.error("Failed to create app:", error);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <>
      <ClosableNotice
        id="cannot-find-your-apps-notice"
        title="Vous ne retrouvez pas vos applications ?"
        severity="warning"
        link={{
          text: "Documentation",
          linkProps: {
            href: "/docs/fournisseur-service/retrouver_apps_espace_partenaires",
          },
        }}
        description="Les applications créées avec l'ancien système de connexion peuvent ne plus être accessibles. Pour les récupérer, veuillez suivre la documentation."
      />

      <section
        className={fr.cx("fr-py-3w")}
        style={{
          backgroundColor: "var(--background-alt-blue-france)",
        }}
        id="apps-hero"
      >
        <div className={fr.cx("fr-container")}>
          <h1 className={fr.cx("fr-h2", "fr-mb-2v")}>Vos applications</h1>
          <p className={fr.cx("fr-mb-0")}>
            Gérez vos applications OpenID Connect en cours de développement.
          </p>
        </div>
      </section>

      <div className={fr.cx("fr-my-4w", "fr-container")}>
        <div className={fr.cx("fr-grid-row", "fr-grid-row--middle", "fr-grid-row--gutters")}>
          <div className={fr.cx("fr-col")}>
            <h2 className={fr.cx("fr-h3", "fr-mb-2v")}>Fournisseurs de Service</h2>
          </div>
        </div>

        <div className={fr.cx("fr-grid-row", "fr-grid-row--gutters", "fr-pb-6w")}>
          {apps.length === 0 && (
            <div className={fr.cx("fr-col-12")}>
              <p>Aucun Fournisseur de Service n&rsquo;est encore associé à votre email.</p>
              <p>Vous pouvez en créer un avec le bouton ci-dessous.</p>
            </div>
          )}

          <div className={fr.cx("fr-col-12")}>
            <Button onClick={handleCreate} disabled={isCreating} iconId="fr-icon-add-line">
              {isCreating ? "Création en cours..." : "Créer un nouveau fournisseur de service"}
            </Button>
          </div>

          {apps.map((app) => (
            <div key={app._id} className={fr.cx("fr-col-12", "fr-col-md-6")}>
              <Card
                background
                border
                // desc={app.title || app.name}
                horizontal
                linkProps={{
                  href: `/apps/${app._id}`,
                }}
                size="small"
                start={
                  <>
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
                  </>
                }
                end={
                  <span className={fr.cx("fr-mb-0", "fr-text--xs")}>
                    {app.createdAt && app.updatedAt && (
                      <span className={fr.cx("fr-mb-0", "fr-text--md")}>
                        <strong>Date de création :</strong> {app.createdAt.substring(8, 10)}/
                        {app.createdAt.substring(5, 7)}/{app.createdAt.substring(0, 4)}
                        <br />
                        <strong>Date de mise à jour :</strong> {app.updatedAt.substring(8, 10)}/
                        {app.updatedAt.substring(5, 7)}/{app.updatedAt.substring(0, 4)}
                      </span>
                    )}
                  </span>
                }
                title={app.name}
                titleAs="h2"
              />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
