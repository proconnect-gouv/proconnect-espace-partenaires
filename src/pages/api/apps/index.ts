import { NextApiRequest, NextApiResponse } from "next";
import { ProconnectSessionExpiredError, apiPartenairesClient } from "../../../lib/api-partenaires";
import { logger } from "../../../lib/log";
import { getSessionUser } from "../../../lib/session";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const user = await getSessionUser(req, res);
  if (!user) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  try {
    if (req.method === "GET") {
      const apps = await apiPartenairesClient.listOidcClients(user);
      return res.status(200).json(apps);
    }

    if (req.method === "POST") {
      const app = await apiPartenairesClient.createOidcClient(user, {
        name: "Nouvelle application",
        redirect_uris: [],
        post_logout_redirect_uris: [],
        active: true,
        id_token_signed_response_alg: "RS256",
        userinfo_signed_response_alg: "RS256",
      });

      return res.status(200).json(app);
    }

    return res.status(405).json({ message: "Method not allowed" });
  } catch (error) {
    if (error instanceof ProconnectSessionExpiredError) {
      return res.status(401).json({ message: "ProConnect session expired" });
    }
    logger.error("API error:", error);
    return res.status(500).json({ message: "Error processing request" });
  }
}
