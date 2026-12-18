# checkout-store

Tienda de un solo flujo de compra: el cliente ve los productos con su stock, paga con tarjeta a través de una pasarela de pagos (sandbox) y recibe el resultado. Al terminar, la transacción queda actualizada, el producto se asigna a una entrega y el stock se descuenta.

| | |
|---|---|
| Frontend | https://d259bww15glfhp.cloudfront.net |
| API | https://ax7hhp5pch.execute-api.us-east-2.amazonaws.com |
| Swagger | https://ax7hhp5pch.execute-api.us-east-2.amazonaws.com/docs (OpenAPI JSON en `/docs/openapi.json`) |
| Región AWS | `us-east-2` |
| Postman | [`postman/checkout-store.postman_collection.json`](postman/checkout-store.postman_collection.json) |

## Contenido

- [Flujo](#flujo)
- [Arquitectura](#arquitectura)
- [Modelo de datos](#modelo-de-datos)
- [API](#api)
- [Correr en local](#correr-en-local)
- [Tests y cobertura](#tests-y-cobertura)
- [Pruebas manuales](#pruebas-manuales)
- [Seguridad](#seguridad)
- [Deploy en AWS](#deploy-en-aws)
- [Decisiones y limitaciones](#decisiones-y-limitaciones)

## Flujo

1. **Producto**: lista de productos con precio y unidades disponibles.
2. **Pagar con tarjeta**: modal con datos de la tarjeta (Luhn, vencimiento, CVC, detección VISA/Mastercard con su logo) y datos de entrega. El cliente acepta los términos de la pasarela y la autorización de datos personales.
3. **Resumen**: backdrop con monto del producto, tarifa base, envío y total.
4. **Estado final**: APPROVED, DECLINED, VOIDED o ERROR. Si la pasarela sigue en PENDING, se puede consultar de nuevo.
5. **Volver a la tienda**: con el stock ya actualizado.

Qué pasa al pagar:

```mermaid
sequenceDiagram
    participant B as Navegador
    participant G as Pasarela de pagos
    participant A as API (Lambda)
    participant D as DynamoDB

    B->>A: GET /payment-gateway/card-encryption-key
    B->>G: POST /tokens/cards (JWE con la tarjeta, llave pública)
    G-->>B: token de un solo uso (marca, últimos 4)
    B->>A: POST /transactions (Idempotency-Key, token, entrega)
    A->>D: TransactWrite: transacción PENDING + reserva de stock + llave de idempotencia
    A->>G: POST /transactions (firma de integridad, llave privada)
    loop hasta estado final (máx. 5 intentos)
        A->>G: GET /transactions/{id}
    end
    A->>D: TransactWrite: estado final + entrega (aprobada) o liberación de stock
    A-->>B: 201 transacción
    G-->>A: POST /webhooks/payment-events (checksum)
```

La tarjeta se cifra en el navegador y viaja directo a la pasarela. El número y el CVC nunca llegan al backend ni se guardan; de la tarjeta solo se guardan la marca y los últimos 4 dígitos.

## Arquitectura

Monorepo con tres partes:

```
backend/    NestJS 11 + TypeScript, arquitectura hexagonal
frontend/   React 19 + Vite + Redux Toolkit (SPA)
infra/      Terraform: DynamoDB, Lambda, API Gateway HTTP, S3 + CloudFront
postman/    Colección de la API
```

### Backend: puertos y adaptadores

```mermaid
flowchart LR
    subgraph infrastructure
        HTTP[Controllers + DTOs<br/>class-validator]
        DDB[DynamoDB repositories]
        PGW[HTTP payment gateway adapter]
    end
    subgraph application
        UC[Use cases<br/>Result / ResultAsync]
        P[(Ports)]
    end
    subgraph domain
        E[Product, Customer, Transaction,<br/>Delivery, CheckoutAmounts]
    end
    HTTP --> UC
    UC --> E
    UC --> P
    DDB -. implementa .-> P
    PGW -. implementa .-> P
```

- `src/domain`: entidades y reglas puras (cálculo de montos en centavos, transiciones de estado, creación de la entrega). No depende de Nest ni de AWS.
- `src/application/ports`: interfaces que el núcleo necesita (`ProductRepository`, `TransactionRepository`, `PaymentGatewayPort`, `Clock`, `IdGenerator`, `Sleeper`).
- `src/application/use-cases`: un caso de uso por operación. Son clases planas sin decoradores de Nest; se cablean con factories en `app.module.ts`.
- `src/infrastructure`: controllers, DTOs, adaptadores de DynamoDB y de la pasarela, configuración.

Los controllers no tienen lógica: validan la entrada, mapean el DTO a un comando plano, llaman al caso de uso y traducen el error de dominio a HTTP (`domain-error.mapper.ts`).

### Railway Oriented Programming

`src/shared/result.ts` implementa un `Result<T, E>` y un `ResultAsync<T, E>` propios (`map`, `andThen`, `mapErr`, `orElse`, `fold`). Los errores de negocio viajan por el carril de error como `DomainError` (`NOT_FOUND`, `OUT_OF_STOCK`, `CONFLICT`, `INVALID_SIGNATURE`, `PAYMENT_GATEWAY_ERROR`…) y no se lanzan excepciones. Solo las fallas de infraestructura (DynamoDB caído, por ejemplo) se lanzan y terminan en un 500 genérico.

El caso central, `CreateTransactionUseCase`, se lee como un riel:

```
¿ya existe la llave de idempotencia? → stock disponible → cotización → cliente (upsert)
→ transacción PENDING + reserva atómica de stock → cobro en la pasarela → espera acotada del estado final
```

Si la pasarela rechaza el cobro, la transacción se cierra como `ERROR` y se libera el stock. La respuesta es la transacción, no un error HTTP.

### Frontend: Flux con Redux Toolkit

- `features/products`: slice y página de productos.
- `features/checkout`: `checkout-slice` (persistido), `payment-slice` (solo en memoria) y los thunks del flujo (`openCheckout`, `submitDetails`, `pay`, `pollTransaction`, `resumeCheckout`, `finishCheckout`).
- Los efectos (API, tokenización, `sleep`, generación de ids) llegan a los thunks por `extraArgument`, lo que permite probarlos sin red.
- `redux-persist` guarda solo el slice `checkout` en `localStorage`: paso actual, producto, datos de entrega, marca y últimos 4 de la tarjeta, cotización, llave de idempotencia y transacción. El token de la tarjeta vive en `payment`, que no se persiste. El número y el CVC solo existen en el estado local del formulario.
- Si el usuario recarga, la app vuelve al paso en que estaba. Si recarga a mitad del pago, busca la transacción por su llave de idempotencia (`GET /transactions?idempotencyKey=`) y sigue consultando su estado.
- CSS propio con CSS Modules, variables y flexbox/grid, mobile-first desde 320px (probado en 375×667). El modal es un bottom sheet en móvil y un diálogo centrado desde 640px.

## Modelo de datos

DynamoDB, todas las tablas en modo on-demand con point-in-time recovery. El prefijo es `checkout-store`.

| Tabla | Clave | Índices | Contenido |
|---|---|---|---|
| `products` | `id` | — | nombre, descripción, `priceInCents`, `currency`, `stock`, `imageUrl` |
| `customers` | `id` | `email-index` (email) | email normalizado, nombre, celular |
| `transactions` | `id` (= `reference` en la pasarela) | — | producto, cantidad, cliente, `amounts` (producto, tarifa base, envío, total en centavos), dirección de envío, `status`, `gatewayTransactionId`, `card` (marca, últimos 4), `deliveryId` |
| `deliveries` | `id` | `transactionId-index` | transacción, cliente, producto, dirección, `status` (`PREPARING`) |
| `idempotency-keys` | `idempotencyKey` | — | `transactionId` |

Ejemplo de transacción guardada:

```json
{
  "id": "579b4762-037b-4ab1-b298-6a5b4f7b813a",
  "reference": "579b4762-037b-4ab1-b298-6a5b4f7b813a",
  "idempotencyKey": "3b241101-e2bb-4255-8caf-4136c566a962",
  "productId": "6f1c2f9a-1b7e-4f0e-9a51-3f3c1d2b7a10",
  "quantity": 1,
  "customerId": "a1c3…",
  "customerEmail": "ana.perez@example.com",
  "amounts": {
    "productAmountInCents": 24990000,
    "baseFeeInCents": 300000,
    "deliveryFeeInCents": 1000000,
    "totalInCents": 26290000,
    "currency": "COP"
  },
  "shippingAddress": { "addressLine1": "Calle 80 # 45-10", "city": "Barranquilla", "region": "Atlántico", "country": "CO", "recipientName": "Ana Pérez", "phoneNumber": "3001234567" },
  "status": "APPROVED",
  "gatewayTransactionId": "15113-1766075600-12345",
  "card": { "brand": "VISA", "lastFour": "4242" },
  "deliveryId": "d7e0…",
  "createdAt": "2026-12-18T15:53:20.000Z",
  "updatedAt": "2026-12-18T15:53:24.000Z"
}
```

Cómo se evitan la sobreventa y el doble cobro:

- **Crear** la transacción es un solo `TransactWriteItems` con tres operaciones: descontar `stock` con la condición `stock >= :quantity`, guardar la llave de idempotencia con `attribute_not_exists` y guardar la transacción. Si dos clientes compran la última unidad al mismo tiempo, uno recibe `409 OUT_OF_STOCK`.
- **Finalizar** es otro `TransactWriteItems` condicionado a `status = PENDING`: actualiza el estado y, según el resultado, crea la entrega (aprobada) o devuelve el stock (rechazada, anulada o error). El polling y el webhook pueden llegar a la vez; el que pierde la condición relee el estado ganador.

Los productos se cargan con un seed (`npm run db:setup` en local, `db:seed:aws` en AWS). Solo inserta los productos que faltan, así que no reinicia el stock. No hay endpoint para crear productos.

## API

Todos los montos son enteros en centavos (COP). La validación de entrada usa `class-validator` con `whitelist` y `forbidNonWhitelisted`: cualquier campo no declarado responde 400.

| Método | Ruta | Respuestas | Descripción |
|---|---|---|---|
| GET | `/products` | 200 | Productos con stock |
| GET | `/products/{id}` | 200, 400, 404 | Un producto |
| GET | `/products/{id}/quote` | 200, 404 | Producto + tarifa base + envío = total |
| POST | `/customers` | 201 creado, 200 actualizado, 400 | Upsert por email |
| GET | `/customers/{id}` | 200, 404 | Un cliente |
| POST | `/transactions` | 201 creada, 200 repetida (misma llave), 400, 404, 409 sin stock, 429, 502 | Crea, cobra y espera el estado final. Header `Idempotency-Key` (UUID) obligatorio |
| GET | `/transactions/{id}` | 200, 404 | Estado actual; si está PENDING lo refresca con la pasarela |
| GET | `/transactions?idempotencyKey=` | 200, 400, 404 | Recupera un intento de pago tras perder la respuesta |
| GET | `/transactions/{id}/delivery` | 200, 404 | Entrega asignada (solo si fue aprobada) |
| GET | `/deliveries/{id}` | 200, 404 | Una entrega |
| GET | `/payment-gateway/acceptance-tokens` | 200, 502 | Contratos que el cliente debe aceptar, con sus enlaces |
| GET | `/payment-gateway/card-encryption-key` | 200, 502 | Llave pública para cifrar la tarjeta en el navegador |
| POST | `/webhooks/payment-events` | 200, 401 checksum inválido, 422 monto distinto | Eventos `transaction.updated` de la pasarela |

Ejemplo de compra:

```bash
curl -X POST "$API_URL/transactions" \
  -H 'Content-Type: application/json' \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{
    "productId": "6f1c2f9a-1b7e-4f0e-9a51-3f3c1d2b7a10",
    "customer": { "email": "ana.perez@example.com", "fullName": "Ana Pérez", "phoneNumber": "3001234567" },
    "shippingAddress": {
      "addressLine1": "Calle 80 # 45-10", "city": "Barranquilla", "region": "Atlántico",
      "country": "CO", "recipientName": "Ana Pérez", "phoneNumber": "3001234567"
    },
    "payment": {
      "cardToken": "tok_stagtest_…", "installments": 1,
      "acceptanceToken": "<de /payment-gateway/acceptance-tokens>",
      "personalDataAuthToken": "<de /payment-gateway/acceptance-tokens>"
    }
  }'
```

```json
{
  "id": "579b4762-037b-4ab1-b298-6a5b4f7b813a",
  "reference": "579b4762-037b-4ab1-b298-6a5b4f7b813a",
  "status": "APPROVED",
  "productId": "6f1c2f9a-1b7e-4f0e-9a51-3f3c1d2b7a10",
  "quantity": 1,
  "customerId": "a1c3…",
  "amounts": { "productAmountInCents": 24990000, "baseFeeInCents": 300000, "deliveryFeeInCents": 1000000, "totalInCents": 26290000, "currency": "COP" },
  "card": { "brand": "VISA", "lastFour": "4242" },
  "gatewayTransactionId": "15113-1766075600-12345",
  "deliveryId": "d7e0…",
  "createdAt": "2026-12-18T15:53:20.000Z",
  "updatedAt": "2026-12-18T15:53:24.000Z"
}
```

Errores con un formato estable:

```json
{ "statusCode": 409, "error": "OUT_OF_STOCK", "message": "Product 6f1c… is out of stock" }
```

La colección de Postman sigue el flujo completo: tokens de aceptación, tokenización de una tarjeta de prueba directo en la pasarela, transacción, consulta y entrega. Tarjetas del sandbox: `4242 4242 4242 4242` → APPROVED, `4111 1111 1111 1111` → DECLINED, cualquier fecha futura y CVC de 3 dígitos.

## Correr en local

Requisitos: Node 22, Docker.

```bash
docker compose up -d
```

```bash
cd backend && cp .env.example .env
```

Completa en `backend/.env` las llaves del sandbox de la pasarela (`PAYMENT_GATEWAY_*`) y las tarifas (`BASE_FEE_IN_CENTS`, `DELIVERY_FEE_IN_CENTS`). Luego:

```bash
npm ci && npm run db:setup && npm run start:dev
```

La API queda en `http://localhost:3000` y Swagger en `http://localhost:3000/docs`.

```bash
cd frontend && cp .env.example .env
```

Completa `VITE_PAYMENT_GATEWAY_BASE_URL` y `VITE_PAYMENT_GATEWAY_PUBLIC_KEY` (la llave pública; la privada nunca va al front). Luego:

```bash
npm ci && npm run dev
```

La tienda queda en `http://localhost:5173`.

## Tests y cobertura

Jest en ambos proyectos. `coverageThreshold` global al 80% (statements, branches, functions, lines): si baja, `npm run test:cov` falla.

```bash
cd backend && npm run test:cov
```

```bash
cd frontend && npm run test:cov
```

Resultados actuales:

**Backend**: 19 suites, 128 tests

```
Statements   : 100% ( 708/708 )
Branches     : 86.73% ( 268/309 )
Functions    : 100% ( 217/217 )
Lines        : 100% ( 642/642 )
```

**Frontend**: 10 suites, 91 tests

```
Statements   : 99.48% ( 580/583 )
Branches     : 96.49% ( 248/257 )
Functions    : 98.57% ( 138/140 )
Lines        : 99.41% ( 512/515 )
```

Qué cubre cada lado:

- **Dominio y casos de uso**: corren contra fakes de los puertos (`backend/test/fakes`), incluidos un `FakePaymentGateway` programable y repositorios en memoria que respetan la misma atomicidad que DynamoDB. Hay tests de concurrencia: doble clic con la misma llave y dos compras simultáneas de la última unidad.
- **Adaptadores**: DynamoDB con el cliente mockeado (comandos, condiciones y mapeo de cancelaciones a `OUT_OF_STOCK`/`CONFLICT`); pasarela con `fetch` mockeado (cuerpo exacto, firma, errores, timeouts, verificación de eventos).
- **API**: `test/api.e2e.spec.ts` levanta la app real de Nest con los fakes y prueba códigos HTTP, validación, idempotencia, CORS, headers de seguridad, rate limit y el documento OpenAPI.
- **Frontend**: validaciones (Luhn, marcas, vencimiento), slices, thunks (pago, polling, reanudación tras refresh, doble clic), componentes con Testing Library y la tokenización. Este último test cifra con una llave RSA real y descifra el JWE para comprobar que la tarjeta no viaja en claro. Otro test verifica que `localStorage` no contiene el token.

## Pruebas manuales

Hechas sobre el despliegue en CloudFront con las tarjetas del sandbox y datos ficticios:

| Caso | Resultado |
|---|---|
| Tarjeta `4242 4242 4242 4242` | APPROVED, total correcto (producto + tarifa base + envío) y stock descontado en 1 |
| Tarjeta `4111 1111 1111 1111` | DECLINED, sin cambios en el stock |
| Refresco (F5) en el resumen | Recupera producto, total, tarjeta enmascarada y dirección |
| Refresco (F5) en la pantalla de pago aprobado | Muestra la misma transacción, no cobra de nuevo y el stock baja una sola unidad |
| iPhone SE (375×667) | Sin desbordes en la tienda, el modal, el resumen ni el estado final |

Contra la API desplegada también se comprobaron:

- La repetición con la misma `Idempotency-Key`: 200 con la misma transacción.
- La validación de entrada: 400.
- El CORS limitado al dominio del frontend.
- Los headers de seguridad de CloudFront y la redirección de HTTP a HTTPS.

## Seguridad

- **Datos de tarjeta**: el navegador pide al backend la llave pública de la pasarela (la pasarela no permite leerla cross-origin), cifra número, CVC, vencimiento y titular con JWE (RSA-OAEP-256 + A256GCM) y los envía directo a la pasarela. El backend solo recibe un token de un solo uso y guarda marca y últimos 4. Nada de la tarjeta se persiste en `localStorage`.
- **Llaves**: la privada, el secreto de integridad y el de eventos solo existen en el backend (`.env` local o variables sensibles de Terraform). El repo solo tiene `.env.example` y `terraform.tfvars.example` con placeholders.
- **Firma de integridad**: SHA-256 de `reference + amount_in_cents + currency + secreto`. Se verificó contra el ejemplo de la documentación.
- **Webhook**: checksum SHA-256 de los valores de `signature.properties` + `timestamp` + secreto de eventos, comparado en tiempo constante. Además el monto del evento debe coincidir con el de la transacción.
- **API**:
  - `helmet` y CORS restringido al dominio del frontend (solo GET/POST y headers `Content-Type`, `Idempotency-Key`).
  - Rate limit global de 100 req/min y de 10 req/min en `POST /transactions`, más el throttling de API Gateway.
  - Validación estricta y `x-powered-by` desactivado.
  - Errores inesperados como 500 genérico; los logs nunca incluyen cuerpos de request, llaves ni tokens.
- **Frontend en CloudFront**: solo HTTPS (redirección y TLS 1.2+), bucket privado con Origin Access Control y un response headers policy con HSTS (preload), CSP (`default-src 'self'`, `frame-ancestors 'none'`, `connect-src` limitado a la API y la pasarela), `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` y `Cross-Origin-Opener-Policy`.
- **IAM**: la Lambda solo puede hacer `GetItem/PutItem/UpdateItem/ConditionCheckItem/Query/Scan` sobre sus cinco tablas.

## Deploy en AWS

Recursos que crea Terraform (`infra/`):

- 5 tablas DynamoDB on-demand.
- Lambda `nodejs22.x` arm64 con el adaptador `@codegenie/serverless-express`.
- API Gateway HTTP API con throttling y access logs sin cuerpos.
- Bucket S3 privado y distribución CloudFront con los headers de seguridad.

Todo se despliega en `us-east-2` (variable `aws_region`), la región que permite la cuenta AWS usada; su política de organización bloquea las demás regiones.

Requisitos: Terraform ≥ 1.9, AWS CLI con credenciales y las llaves del sandbox como variables:

```bash
export TF_VAR_payment_gateway_base_url=... TF_VAR_payment_gateway_public_key=... TF_VAR_payment_gateway_private_key=... TF_VAR_payment_gateway_events_secret=... TF_VAR_payment_gateway_integrity_secret=...
```

```bash
infra/scripts/deploy.sh
```

El script empaqueta la API con dependencias de producción, aplica Terraform y carga los productos. Después compila el frontend apuntando a la URL de la API, lo sube a S3 (assets inmutables, `index.html` sin caché) e invalida CloudFront. Al final imprime las URLs.

Para que la pasarela envíe eventos, la URL `<api_url>/webhooks/payment-events` debe registrarse en su panel. Sin ella el flujo funciona igual: la API consulta el estado por polling.

## Decisiones y limitaciones

- **Una unidad por compra.** El flujo pedido es de un producto; la cantidad está modelada en el dominio (`CHECKOUT_QUANTITY = 1`) para no cambiar el esquema si se amplía.
- **El stock se reserva al crear la transacción** y se libera si el pago no se aprueba. Así se cumple "actualizar stock al terminar" sin vender dos veces la última unidad mientras la pasarela responde.
- **Polling acotado dentro del request**: hasta 5 consultas cada 2 s, por debajo del límite de 29 s de API Gateway. Si la pasarela no confirma, la transacción queda PENDING y `GET /transactions/{id}` vuelve a consultarla; el front reintenta hasta 10 veces.
- **Los tokens de aceptación de la pasarela son de un solo uso.** El front los descarta después de cada cobro, junto con el token de la tarjeta, y pide unos nuevos para la siguiente compra.
- **Si la llamada de cobro falla por red**, la transacción se cierra como ERROR y libera el stock. En un sistema real haría falta conciliar contra la pasarela por `reference`, porque el cobro pudo haberse creado del otro lado.
- **El email del cliente se busca por un GSI**, que es eventualmente consistente. Dos registros simultáneos del mismo email nuevo podrían crear dos clientes; para esta prueba se aceptó.
- **El rate limit de Nest es en memoria por instancia de Lambda**; el límite efectivo lo pone el throttling de API Gateway.
- **Versiones**:
  - NestJS 11 y no 12, porque Nest 12 solo publica ESM y Jest no lo carga en Node 22 sin transformar `node_modules`.
  - TypeScript 6.0 y no 7, porque ts-jest y typescript-eslint todavía no soportan 7.
- **La documentación de eventos de la pasarela imprime un checksum de ejemplo** que no corresponde a la cadena que muestra. El test valida la regla documentada (propiedades + timestamp + secreto) contra un SHA-256 independiente. La firma de integridad sí coincide con su ejemplo.
- **Imágenes**: ilustraciones SVG (unos 1–2 KB cada una), con `width`/`height` para evitar saltos de layout, `loading="lazy"` y `decoding="async"`. La primera se carga con `fetchpriority="high"`.
