// A sentinela sobre o próprio monorepo: override que a raiz venha a ter reprova aqui quando o
// terceiro consertar (o `sharp` da raiz saiu assim, na estreia da 0.6.0).
import { join } from "node:path";
import { suiteDosOverrides } from "../src/vitest.js";

suiteDosOverrides({ raiz: join(import.meta.dirname, "..", "..", "..") });
