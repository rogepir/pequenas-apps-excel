# Motor de lectura en C#

El motor de lectura de documentos lo escribí primero en C# (.NET 10), como proyecto personal. La app de la carpeta
`../app/` es su traducción a JavaScript, regla a regla, para que funcione en el navegador. Aquí está el código
original del motor, solo para leer.

**Esta carpeta no se puede abrir ni ejecutar en un navegador.** Para probar la aplicación, abre `../app/index.html`.
Todos los documentos y nombres de ejemplo del repositorio son inventados.

## Qué hace

Reconocimiento de texto (ONNX Runtime + OpenCV), orientación y enderezado de la foto, zona de lectura mecánica (MRZ) con
sus dígitos de control, clasificador del tipo de papel, DNI y NIE, IBAN, número de la Seguridad Social, domicilio,
códigos postales, cotejo entre documentos y caducidad.

| Archivos                                                                                                                                                                                                    | Qué contienen                                                                                     |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `OcrEngine*.cs`, `PilResize.cs`, `Pagina.cs`, `Enderezado.cs`                                                                                                                                               | Detección y reconocimiento de texto, giro, escalado y fotos torcidas                              |
| `PaginasDePdf.cs`, `HojaConVarios.cs`, `RecorteDeHoja.cs`                                                                                                                                                   | PDF de hasta 20 páginas y hojas que traen varios documentos (se parten y se lee cada trozo)       |
| `Mrz*.cs`, `BandaMrz.cs`, `Td3Parcial.cs`                                                                                                                                                                   | Lectura y reparación de la zona de lectura mecánica, también cuando llega incompleta              |
| `Clasificador*.cs`, `ClasificaPorRotulos.cs`, `Documentos.cs`                                                                                                                                               | Qué papel es cada foto, por sus palabras, sus rótulos y sus campos                                |
| `DatosDelAnverso*.cs`, `DatosDelPasaporte*.cs`, `DatosDelCertificadoNie.cs`, `RotuloYValor.cs`                                                                                                              | Datos impresos de cada documento, leídos por la posición de su rótulo                             |
| `Extractor*.cs`, `DniONie.cs`, `Iban.cs`, `Nuss.cs`, `Caducidad.cs`, `Paises*.cs`                                                                                                                           | Sacar cada dato y comprobarlo                                                                     |
| `Domicilio*.cs`, `DomicilioSinRotulo.cs`, `RestoDomicilio.cs`, `LetrasDeLaCalle.cs`, `CodigoPostalLeido.cs`, `ContrasteDomicilio.cs`, `RelecturaDeZonas.cs`, `Geo.cs`, `Callejero.cs`, `CotejoDomicilio.cs` | Domicilio, código postal, población y provincia                                                   |
| `Cotejo.cs`, `NombreSeguido.cs`, `Fusion.cs`, `LectorDocumentos.cs`                                                                                                                                         | Juntar lo leído en varios papeles de la misma persona y comprobar que es ella                     |
| `Mejoras*.cs`                                                                                                                                                                                               | Interruptores de cada mejora y notas de medición sobre un banco de pruebas, sin datos de personas |

`OcrEngine.V6.cs` y las mejoras que están apagadas en `Mejoras.cs` se probaron y no entraron; se dejan como estaban.

## Qué no está aquí

- **Los modelos de reconocimiento de texto** (unos 24 MB, Apache-2.0). Son los de PaddleOCR tal como vienen en el
  paquete de Python `rapidocr-onnxruntime` 1.4.4 (`ch_PP-OCRv4_det_infer.onnx`, `ch_PP-OCRv4_rec_infer.onnx` y
  `ch_ppocr_mobile_v2.0_cls_infer.onnx`) y, opcional, el modelo `latin_PP-OCRv5_mobile_rec` convertido a ONNX.
- **Los datos de referencia**: códigos postales de GeoNames (CC BY 4.0) y el callejero del Censo Electoral del INE
  (datos abiertos). La versión web lleva su propia tabla en `../app/lib/geo/`.
- **El resto de la aplicación de escritorio** (ventana, guardado y generación de Excel). No se publica: lo que se
  enseña y se prueba es la versión web.

## Dependencias

| Paquete                                 | Versión         | Licencia            |
| --------------------------------------- | --------------- | ------------------- |
| Microsoft.ML.OnnxRuntime                | 1.32.0          | MIT                 |
| OpenCvSharp4 y OpenCvSharp4.runtime.win | 4.14.0.20261127 | Apache-2.0          |
| Clipper2                                | 2.0.0           | Boost               |
| Docnet.Core (incluye PDFium)            | 2.6.0           | MIT (PDFium: BSD-3) |

## Notas

- Este código no se ha compilado en el entorno donde se preparó el repositorio. No hay pruebas de C# aquí: las
  pruebas de las reglas están en `../pruebas/` y comprueban la versión web, que traduce estas mismas reglas.
- Los ejemplos de documentos y de nombres de los comentarios son ficticios.
