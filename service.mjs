import { type } from "arktype";
import nextjs from "@prisma/composer/nextjs";
import { secretString } from "@prisma/composer/arktype";
import { compute } from "@prisma/composer-prisma-cloud";
import { postgres, dataContract } from "@prisma/composer-prisma-cloud/orm";
import contractJson from "./src/prisma/contract.json" with { type: "json" };

export default compute({
  name: "uncommon",
  deps: { db: postgres(dataContract(contractJson)) },
  input: type({
    authSecret: secretString(),
  }),
  build: nextjs({ module: import.meta.url, appDir: "." }),
});
