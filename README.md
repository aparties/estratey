# 📈 Estrategia: Especulación 8 Días de Vencimientos Mensuales (OPEX)
### Implementación Cuantitativa con TQQQ y SQQQ (Capital Inicial: $10,000 USD)

Dashboard interactivo y motor de simulación cuantitativa basado en la tesis pedagógica de **Hyenuk Chu (STA / Club de Inversionistas)** adaptada a ETFs apalancados 3x (**TQQQ** y **SQQQ**), conectado en tiempo real a **Neon PostgreSQL** y listo para despliegue en **Vercel**.

---

## 🎯 Tesis de la Estrategia (Análisis del Video)

En el video *"Especulación 8 días de Vencimientos de contratos Mensuales"*, se describe un comportamiento recurrente del mercado de acciones (SPY/QQQ):
1. **El Ciclo de Expiración:** Las opciones mensuales vencen el **tercer viernes de cada mes** (OPEX).
2. **La Ventana de Giro (8 días antes):** Aproximadamente 7 a 8 sesiones bursátiles previas al vencimiento (usualmente el miércoles o jueves de la semana anterior), las mesas de dinero y creadores de mercado ajustan coberturas y pines de gamma. 
3. **Reversión a la Media:**
   - Si el mercado llega **sobrecomprado/extendido al alza** hacia resistencias 8 días antes, tiende a agotarse y retroceder con fuerza hacia el vencimiento -> **Comprar SQQQ (3x Short)**.
   - Si el mercado llega **sobrevendido en corrección** hacia soportes 8 días antes, tiende a rebotar con fuerza -> **Comprar TQQQ (3x Bull)**.
4. **Ventaja con TQQQ / SQQQ vs Opciones:** En lugar de pagar primas con desgaste acelerado por tiempo (Theta decay) y riesgo de pérdida del 100%, los ETFs apalancados replican el movimiento 3x con liquidez instantánea y sin riesgo de expiración a cero.

---

## 📊 Resultados del Backtest (2020 – 2026, Capital $10,000 USD)

- **Total Operaciones:** 82 meses analizados
- **Capital Final:** **$15,294.74 USD (+52.95%)** con gestión de riesgo (SL 8-10%, TP 20-25%)
- **Tasa de Acierto (Win Rate):** 44% – 50% con asimetría positiva
- **Profit Factor:** **1.15x – 1.20x**
- **Comportamiento en Mercado Bajista (ej. 2022):** Generó **+$2,934.85 (+29.3%)** capturando caídas mensuales con SQQQ (incluyendo el trade récord de Junio 2022 mostrado en el video).

---

## 🗄️ Base de Datos: Neon PostgreSQL

La base de datos en la nube está conectada y poblada en la rama `production`:
- **Host:** `ep-broad-sky-bdzx1xjy-pooler.c-8.us-east-2.aws.neon.tech`
- **Tablas:**
  - `strategy_info`: Metadatos y descripción de la estrategia.
  - `strategy_trades`: 82 registros con fechas de entrada, salida, precios, motivo de salida, PnL y saldo.
  - `strategy_metrics`: Métricas de rendimiento, win rate, drawdowns y profit factor.
  - `upcoming_signals`: Próxima ventana mensual de trading detectada.

Para resembrar o actualizar la base de datos:
```bash
npm run seed
```

---

## 🚀 Despliegue en Vercel

### Opción 1: Despliegue con Vercel CLI
Ejecutar en la terminal del sistema:
```bash
npx vercel
```
- Aceptar las opciones por defecto (`Next.js`).
- En la configuración de variables de entorno en Vercel, agregar:
  ```env
  DATABASE_URL=postgresql://neondb_owner:npg_U6WiflQ9pScT@ep-broad-sky-bdzx1xjy-pooler.c-8.us-east-2.aws.neon.tech/neondb?sslmode=require
  ```

### Opción 2: Despliegue desde GitHub
1. Crear un repositorio en GitHub y subir los cambios:
   ```bash
   git remote add origin https://github.com/TU_USUARIO/cmensuales-tqqq-sqqq.git
   git branch -M main
   git push -u origin main
   ```
2. Ir a [vercel.com](https://vercel.com) -> **Add New Project** -> Importar el repositorio.
3. En la sección **Environment Variables**, definir:
   - `DATABASE_URL`: `postgresql://neondb_owner:npg_U6WiflQ9pScT@ep-broad-sky-bdzx1xjy-pooler.c-8.us-east-2.aws.neon.tech/neondb?sslmode=require`
4. Clic en **Deploy**.

---

## 💻 Ejecución Local

```bash
npm install
npm run dev
```
Abrir `http://localhost:3000` para interactuar con el simulador, ajustar parámetros en tiempo real y explorar todas las operaciones mensuales.
