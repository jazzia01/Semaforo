# Security Specification: Portal de Transparencia Ejidal San Isidro

## 1. Data Invariants
1. **Ejidatarios (`/ejidatarios/{ejidatarioId}`)**:
   - `nombre` must be a non-empty string and not exceed 100 characters.
   - `genero` must be exactly `"M"` or `"F"`.
   - `ejido` must be a valid string not exceeding 150 characters.
   - `faenas`, `asambleas`, and `apoyos` must be properly structured arrays of limited size (<= 20).
   - `debeAgua` and `debeFiesta` must be non-negative numbers.

2. **Registros Financieros (`/registrosFinancieros/{registroId}`)**:
   - `tipo` must be either `"ingreso"` or `"gasto"`.
   - `monto` must be a strictly positive number.
   - `concepto` must be a non-empty string and not exceed 200 characters.
   - `fecha` must be a valid date representation.
   - `categoria` must belong to the approved set of classifications.
   - `descripcion` must be a valid string.

3. **Avisos (`/avisos/{avisoId}`)**:
   - `tipo` must be one of `"asamblea"`, `"faena"`, or `"noticia"`.
   - `titulo` and `contenido` must be non-empty strings.
   - `urgente` must be a boolean.
   - `autor` must not exceed 50 characters.

---

## 2. The "Dirty Dozen" Payloads (Malicious Draft Rules Break Attempts)
1. **Payload 1 (ID Poisoning - Ejidatario)**: Injecting 2KB long junk string as ejidatario ID.
2. **Payload 2 (Shadow Update - Ejidatario)**: Attempting to inject a ghost attribute `"isAdmin": true` during a compliance update.
3. **Payload 3 (Negative Value Injection)**: Creating a Registro Financiero with a negative amount (`monto = -50000`).
4. **Payload 4 (Orphaned Account Creation)**: Spoofing the `id` field of another ejidatario to replace their profile.
5. **Payload 5 (PII Email Leak Attempt)**: Requesting a blanket read sequence of all users' secure files.
6. **Payload 6 (Invalid Genre Enum value)**: Setting `genero = "X"` to poison gender classification statistics.
7. **Payload 7 (Massive String Flood in Concepto)**: Putting a 1MB base64 content block inside a financial transaction's `concepto` field.
8. **Payload 8 (Bypassing Immutable Creation Timestamp)**: Altering `createdAt` on update payload to an arbitrary historic date.
9. **Payload 9 (State Shortcutting on Comprobante Approval)**: Attempting to flag validation checks directly as a third-party non-authenticated user.
10. **Payload 10 (Denial of Wallet Recursion Attack)**: Submitting a list query with recursive resource lookups.
11. **Payload 11 (Spoofed Event Author)**: Submitting an Announcement (Aviso) where owner/author ID mismatches the signed-in user authority.
12. **Payload 12 (Empty String Validation Bypass)**: Adding a Registro Financiero with whitespace `"      "` in instead of proper concept name.

---

## 3. Test Runner (Representation Plan)
Under `/firestore.rules.test.ts`, tests are designed to execute client simulation calls for each of the "Dirty Dozen" requests to assure that Firebase returns `PERMISSION_DENIED` and blocks unauthorized updates.
