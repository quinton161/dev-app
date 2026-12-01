import { appRoot } from "@prisma/composer";
import { variable } from "@prisma/composer-prisma-cloud";
import { postgres, dataContract } from "@prisma/composer-prisma-cloud/orm";
import contractJson from "./src/prisma/contract.json" with { type: "json" };
import service from "./service.mjs";

export default appRoot(
  "prisma-postgres-cinereous-elephant",
  ({ provision }) => {
    const authSecret = provision(variable.secret({ name: "AUTH_SECRET" })); // Signs next-auth session cookies.
    const database = provision(
      postgres({
        name: "database",
        contract: dataContract(contractJson),
        config: "./prisma.config.ts",
      }),
    );
    provision(service, { deps: { db: database }, input: { authSecret } });
  },
);
