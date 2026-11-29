# Decisiones Técnicas — HERMOSA TALITA KUMI (Firebase Local + n8n)

## 1. Migración de Express/MySQL/SSE a Firebase
- **Firebase Auth + Custom Claims + Perfil en `users/{uid}`:** Sustituye la gestión manual de contraseñas y JWT, manteniendo control de roles (`admin`, `encargado`, `cliente`) y verificación de cuenta activa (`activo == true`).
- **Cloud Firestore + `onSnapshot`:** Reemplaza MySQL y SSE con suscripciones reactivas nativas en el navegador para agenda, citas del cliente, inventario y auditoría.
- **Cloud Functions v2 (`southamerica-east1`):** Concentra las reglas de negocio, transacciones atómicas y trazabilidad en `auditoria`.
- **Emulador local (`demo-hermosa-talita-kumi`):** Permite desarrollo, pruebas y defensa completa 100% local sin cuenta de pago ni conexión a nube.

## 2. Decisiones Críticas de Ingeniería
1. **Concurrencia determinista en reservas (`agendaLocks/{sucursal}_{fecha}`):** Además de consultar citas en transacción, cada reserva o reprogramación actualiza un documento lock por sucursal y día, garantizando serialización estricta tanto en el emulador como en producción.
2. **Evaluación de capacidad por barrido de eventos (*sweep-line*):** En `functions/src/lib/slots.js`, la capacidad simultánea (`capacidad: 2`) se evalúa instante a instante dentro de `[inicio, fin)`, evitando falsos bloqueos ante citas secuenciales.
3. **Aritmética exacta en centavos enteros (`lib/money.js`):** Toda partición de cuotas y aplicación de pagos trabaja en centavos enteros para garantizar que las cuotas sumen exactamente el total y los saldos cierren en `Bs 0.00`.
4. **Protección del AI Agent frente a *prompt injection*:** En el workflow de n8n `01_htk_chatbot.json`, `clienteId` se inyecta directamente desde el `uid` verificado por Firebase Auth en el webhook y nunca es elegido por el LLM.
5. **Resiliencia con fallback local:** Si n8n no responde dentro del timeout (5 s), `chatbotMensaje` responde automáticamente con un motor de reglas conectado a `faq`, `servicios`, `promociones` y `sucursales`.
6. **Tiempo real del calendario sin PII (`ocupacion/{sucursal}_{fecha}`):** En la arquitectura Firebase, `onSnapshot` sobre la proyección `ocupacion` sustituye a SSE con reconexión automática sin duplicar eventos, exigiendo sesión iniciada y sin exponer jamás datos personales de clientes, con respaldo periódico cada 60 s.
7. **Promociones globales con cálculo en servidor:** `promociones` bloquea escrituras desde el navegador y calcula `porcentajeDescuento` exclusivamente en la Cloud Function `guardarPromocion`, sin referencias a sucursales.
8. **Inventario exclusivo de venta + disponibilidad derivada:** Las solicitudes web (`solicitudes_producto`) nunca descuentan ni reservan inventario; cada venta/movimiento actualiza atómicamente `disponibilidad_productos` para reflejar disponibilidad pública sin exponer cantidades ni costos.
9. **Avisos sonoros sin íconos:** Los avisos persistentes (`avisos`) suenan una sola vez por evento nuevo vía Web Audio API (preparado en la primera interacción del usuario), sin ningún ícono de campana ni sonido en toda la interfaz, configurables desde `preferencias_usuario`.
10. **Solapamiento observado en Baño de Luna (Módulo 09):** Se cargaron los 10 nombres tal cual indicó la propietaria, dejando constancia del solapamiento entre *«Baño de Luna para brazos»* / *«para manos y brazos»* y *«para piernas»* / *«para piernas y pies»* para su decisión de unificación futura.
