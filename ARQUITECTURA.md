# Arquitectura

Cada app vive en su carpeta y se puede leer por separado. No hay servidor: todo pasa en el navegador y ningún dato
sale del ordenador.

```
apps/escandallos/          HTML/JS. index.html + modulos/ (reglas de cálculo separadas de la vista) + datos/ (tarifa de demo)
apps/ventas-y-comandas/    HTML/JS. Misma estructura: modulos/*-reglas.js es la lógica, *-vista.js la pantalla
apps/cartel-de-raciones/   HTML/JS. Dibujo del cartel, reglas de raciones y rotación de menús
apps/fichas-tecnicas/      React + Vite (app/), compilada en demo-web/; worker/ para servirla con contraseña
apps/movimientos-de-personal/
  motor-csharp/            código original del motor de lectura, en C# (.NET), solo para leer
  app/                     versión para navegador del mismo motor, en JavaScript
comun/                     utilidades que usa la versión para navegador de Movimientos
herramientas/
  brigada.py               estilo de los Excels de demo
  pruebas-pantalla.js      lanza las pruebas de pantalla (apps/<app>/pruebas/pantalla*.prueba.js)
```

Librerías de terceros, dentro de cada app en `lib/` con su licencia: SheetJS (Apache-2.0) para leer y escribir
Excel, ExcelJS (MIT), tesseract.js (Apache-2.0) y pdf.js (Apache-2.0) para leer documentos, y la fuente Poppins
(OFL).

Cada app tiene sus pruebas en `pruebas/`. Las de lógica corren en Node; las de pantalla abren la app en un Chrome
real con playwright-core y fallan si hay errores de consola o alguna petición a internet.
