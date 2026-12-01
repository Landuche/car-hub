# Importação em lote

Para cadastrar muitas versões de uma vez. A importação aceita **JSON** ou **CSV** (planilha exportada como CSV, inclusive do Excel/Google Sheets).

- **Na tela:** `/admin` → aba **Importar** → solte o arquivo → **Validar** → **Importar**.
- **Por API:** `POST /api/admin/import?dryRun=true` (só valida) e depois sem o `dryRun`. Header `Authorization: Bearer <token>` de uma conta admin (o mesmo do login), corpo JSON.

Arquivos de apoio nesta pasta:

| Arquivo | Para quê |
|---|---|
| `importacao.schema.json` | JSON Schema completo: entregue para quem (ou qual IA) for gerar os dados |
| `importacao-exemplo.json` | Exemplo em JSON (dados fictícios) |
| `importacao-modelo.csv` | Cabeçalho de planilha pronto, com uma linha de exemplo (fictícia) |

## Como funciona

- **Chave da versão:** marca + modelo + ano-modelo + nome da versão. Maiúsculas/acentos não importam ("Série 3" = "serie 3").
- **Não existe → cria.** Marca e modelo também são criados se faltarem. Versão nova precisa de `fuel`; modelo novo precisa de `bodyType` (basta em **uma** linha daquele modelo; o país da marca, idem).
- **Já existe → atualiza só o que veio.** Campo ausente, vazio ou `null` mantém o valor atual. Para *apagar* um valor, use a tela de edição.
- **Consumo** é exceção: se a linha trouxer consumo, ele **substitui** todo o consumo da versão.
- **Cada versão é independente:** uma linha com erro não impede as outras. O relatório mostra item por item (`CREATED`, `UPDATED`, `ERROR` + motivo).
- **Linhas repetidas** no mesmo arquivo (mesma chave) são apontadas como erro — a primeira vale.
- Até **500 versões** por arquivo.
- **Fotos** não entram pela importação: são enviadas na tela de edição.

## Unidades (fixas — converta antes)

| Campo | Unidade | Conversão comum |
|---|---|---|
| `powerCv` | cv | kW × 1,35962 · hp × 1,01387 |
| `torqueKgfm` | kgfm | Nm ÷ 9,80665 |
| `powerCvEthanol`, `torqueKgfmEthanol` | cv, kgfm | **só versões flex**: o número no etanol. Nelas, `powerCv`/`torqueKgfm` são os da gasolina. Em versão que não roda com etanol, a importação recusa. |
| `accel0To100S` | segundos | |
| `topSpeedKmh` | km/h | mph × 1,60934 |
| dimensões (`...Mm`) | mm | |
| `weightKg`, `payloadKg` | kg | |
| `trunkL`, `fuelTankL` | litros | |
| consumo `city` / `highway` | km/l (km/kWh para `ELECTRICITY`) | mpg (EUA) × 0,425144 · l/100km → 100 ÷ valor |
| `compressionRatio` | número | "10,2:1" → `10.2` |
| `tiresFront` / `tiresRear` | texto | formato `205/55 R16` (o flanco é calculado daqui) |

Números no JSON usam ponto (`10.5`). No CSV, vírgula ou ponto funcionam.

## Valores fixos (enums)

| Campo | Valores |
|---|---|
| `bodyType` | `SEDAN` `HATCH` `SUV` `WAGON` `COUPE` `CONVERTIBLE` `PICKUP` |
| `fuel` | `GASOLINE` `ETHANOL` `FLEX` `DIESEL` `HYBRID` `PLUG_IN_HYBRID` `ELECTRIC` |
| `origin` | `NATIONAL` `IMPORTED` |
| `engine.position` | `FRONT` `MID` `REAR` |
| `engine.layout` | `LONGITUDINAL` `TRANSVERSE` |
| `engine.cylinderArrangement` | `INLINE` `V` `BOXER` |
| `engine.valvetrain` | `SOHC` `DOHC` |
| `engine.camDrive` | `BELT` `CHAIN` `GEAR` |
| `engine.aspiration` | `NATURAL` `TURBO` `SUPERCHARGER` |
| `drive.transmission` | `MANUAL` `AUTOMATIC` `CVT` `AUTOMATED` |
| `drive.drivetrain` | `FWD` `RWD` `AWD` |
| `chassis.steering` | `MECHANICAL` `HYDRAULIC` `ELECTRIC` |
| `equipment.*` (itens) | `STANDARD` (de série) `OPTIONAL` (opcional) `ABSENT` (não tem). **Sem certeza, omita**: omitido fica "sem informação", que é diferente de "não tem". |
| `consumption[].energy` | `GASOLINE` `ETHANOL` `DIESEL` `ELECTRICITY` |

**Consumo × combustível da versão:** gasolina → `GASOLINE`; etanol → `ETHANOL`; flex → `GASOLINE`/`ETHANOL`; diesel → `DIESEL`; híbrido → `GASOLINE`/`ETHANOL`; híbrido plug-in → os dois + `ELECTRICITY`; elétrico → `ELECTRICITY`.

## CSV

Uma linha por versão. Os nomes das colunas são os mesmos caminhos do JSON:

- raiz: `brand`, `brandCountry`, `model`, `bodyType`, `year`, `name`, `generation`, `fuel`, `origin`, `fipeCode`
- ficha: `performance.topSpeedKmh`, `engine.powerCv`, `dimensions.weightKg`, ... (todos os campos do schema)
- consumo: `consumption.GASOLINE.city`, `consumption.GASOLINE.highway`, `consumption.ETHANOL.city`, ...

Colunas podem vir em qualquer ordem e as que não interessam podem ser omitidas. Separador `,` ou `;` (detectado pelo cabeçalho). Coluna com nome desconhecido é apontada antes de enviar — evita que um erro de digitação (`engine.powerHP`) seja ignorado em silêncio.

## Pedindo para uma IA gerar os dados

Entregue o `importacao.schema.json` e esta página, e peça:

> Gere um JSON válido segundo este schema para as versões X, Y e Z. Use exatamente as unidades e os enums documentados. Quando não tiver certeza de um valor, **omita o campo** em vez de estimar. Não invente código FIPE.

Depois valide na aba Importar antes de gravar. Confira as fontes que a IA usou: o projeto não copia dados de outros catálogos (veja SPEC.md), então prefira fichas oficiais dos fabricantes.

## Equipamentos

Números: `equipment.airbags` (0 a 12), `equipment.ncapStars` (estrelas no Latin NCAP, 0 a 5) e `equipment.ncapYear`
(ano do teste). Itens (`STANDARD`, `OPTIONAL` ou `ABSENT`): `abs`, `stabilityControl`, `tractionControl`, `isofix`, `hillStartAssist`, `autonomousBraking`, `airConditioning`, `climateControl`, `smartphoneMirroring`, `rearCamera`, `parkingSensors`, `cruiseControl`, `adaptiveCruise`, `ledHeadlights`.

