# Novedades de XRP Studio

## Versión 0.4.0

Bluetooth más rápido, bloques GPIO y botones más fáciles de leer.

### Robot
* Bluetooth se conecta en pocos segundos, DETENER para el programa sin reiniciar el robot y los archivos de la memoria del robot se abren más rápido, con el aviso "Leyendo archivo...". Actualiza las librerías del robot cuando la app lo ofrezca (conectándolo por USB) para tener todo esto.
* Pasar de USB a Bluetooth es más sencillo, y si cancelas, el cable sigue funcionando.
### Bloques
* Nuevos bloques GPIO: enciende o apaga un pin de la placa, y léelo.
* Los bloques de los servos 3 y 4 vuelven a funcionar en el robot.
### Aspecto
* El texto de los botones Ejecutar y Detener y del aviso "Robot conectado" es blanco y se lee fácil.
* Los iconos de los menús se ven en el tema claro en todos los idiomas.
* La ventana Nuevo archivo tiene el recuadro de carpetas claro en el tema claro.
### Por dentro
* Las versiones se preparan otra vez a mano, y las pruebas revisan los colores nuevos.

## Versión 0.2.0

Un aspecto nuevo y un editor de Python más fácil.

### Aspecto
* Un aspecto nuevo inspirado en VS Code, con los temas Light+ y Dark+, paneles redondeados y una barra de iconos más delgada.
### Editor
* Editor de Python: una caja de fragmentos de código listos para usar, con categorías de colores, explicaciones, búsqueda y arrastrar y soltar.
* Los archivos de bloques guardados con una versión anterior ahora muestran bien su código Python.
### Paneles
* El panel Terminal ahora tiene un botón para cerrarlo.
### Por dentro
* Código y pruebas más ordenados.

## Versión 0.1.0

Primera versión de XRP Studio, basada en XRPWeb.

* Funciona sin internet: instálalo como app y abre sin conexión, con bloques, Python, firmware y controladores.
* Mis proyectos: tus programas se guardan solos en tu dispositivo, con Papelera y Archivados.
* Cuentas y sincronización: entra con Google para guardar tus proyectos en tu cuenta y compartir una tableta.
* Disponible en varios idiomas, con un aspecto amigable y colorido y temas claro y oscuro.
* Un nuevo editor de bloques con búsqueda y un editor de Python con colores y sugerencias.
* Librerías actualizadas para que todo sea rápido y seguro.

## Versión 0.0.4

Bloques en español claro, Papelera y Archivados, y elección del editor.

### Bloques e idioma
* Los bloques, textos de ayuda y categorías en español se reescribieron con palabras sencillas que entienden los niños ("Avanzar 20 cm con fuerza 0.5").
* Un grupo Motores en la caja de bloques, y en teléfonos la caja es una columna de iconos.
### Proyectos
* Papelera: al borrar un proyecto va a la Papelera, donde puedes restaurarlo o borrarlo para siempre (30 días).
* Archivados: oculta un proyecto que no necesitas ahora sin borrarlo, y tráelo de vuelta cuando quieras.
* Los cambios hechos en otro dispositivo aparecen mientras tienes la sesión abierta.
* Al abrir un proyecto, su pestaña aparece enseguida con un mensaje de carga.
### Editor
* Un selector Bloques | Python para elegir cómo ver tu programa.
* El código Python tiene más colores: llamadas a funciones, atributos, constantes y objetos.
### Teléfonos y tabletas
* La parte de abajo de la app se queda en pantalla en teléfonos Android, y la app instalada abre a pantalla completa.
### Por dentro
* Versiones nuevas de React, Blockly, Tailwind, gráficos, el diseño de pestañas y el editor de Python.

## Versión 0.0.3

Teléfonos y tabletas, una app más rápida y actualizaciones automáticas.

### Teléfonos y tabletas
* En pantallas de teléfono hay un botón de menú con tu cuenta abajo.
* El lienzo de bloques hace zoom con dos dedos, y los teléfonos tienen una caja de bloques pequeña para que quepan más bloques.
### Actualizaciones
* La app se actualiza sola al abrirla o recargarla, sin avisos que cerrar.
### Por dentro
* Compilaciones más rápidas, herramientas nuevas y pruebas automáticas de cuentas, sincronización y del aspecto de las pantallas principales.

## Versión 0.0.2

App instalable, guardado automático y proyectos que siguen a tu cuenta.

### Funciona en cualquier lugar
* Instala XRP Studio como app; después de la primera visita abre sin internet.
### Proyectos
* Tus programas se guardan solos un momento después de dejar de escribir, con un indicador Guardando / Guardado.
* Los proyectos se quedan en el navegador y, si entras con Google, se sincronizan con tu cuenta. Usa "Mantener sesión iniciada" en tu propio dispositivo.
* La sesión sigue funcionando por horas y se avisa si un archivo no se pudo guardar.
### Diseño
* Un icono Explorador abre las carpetas; un icono Terminal muestra u oculta la Terminal.
* Los paneles son tarjetas redondeadas, y el árbol de archivos tiene filas más ligeras e iconos de Renombrar y Borrar más claros.

## Versión 0.0.1

La primera versión funcional del fork.

* Funciona sin internet: una versión sin conexión con bloques, Python, firmware y controladores.
* Mis proyectos: los programas viven en tu dispositivo, sin necesidad de iniciar sesión.
* Una barra superior y una pantalla de bienvenida más amigables.
* Entra con Google para guardar proyectos en tu cuenta (incluye el servidor de acceso).
* El botón Ejecutar copia tu programa al robot.
