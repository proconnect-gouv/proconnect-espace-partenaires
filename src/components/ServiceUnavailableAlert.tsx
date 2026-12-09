import { fr } from "@codegouvfr/react-dsfr";

export const ServiceUnavailableAlert = ({ subject, title }: { subject: string; title: string }) => {
  return (
    <div className={fr.cx("fr-container", "fr-my-10w")}>
      <div className={fr.cx("fr-alert", "fr-alert--error")}>
        <h3 className={fr.cx("fr-alert__title")}>{title}</h3>
        <p>
          Nous ne parvenons pas à récupérer {subject}. Réessayez dans quelques minutes. Si le
          problème persiste, écrivez-nous à{" "}
          <a href="mailto:support.partenaires@mail.proconnect.gouv.fr">
            support.partenaires@mail.proconnect.gouv.fr
          </a>
          .
        </p>
      </div>
    </div>
  );
};
