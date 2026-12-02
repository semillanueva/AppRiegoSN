/* ============================================================
   Bitácora Viveros — configuración
   La URL y la key PUBLICABLE pueden ir aquí porque las reglas RLS
   de Supabase protegen los datos. NUNCA poner aquí la secret key
   ni la service_role.
   ============================================================ */
window.CONFIG = {
    supabaseUrl: 'https://rpmtfwkxemhwiecayjbc.supabase.co',
    supabaseKey: 'sb_publishable_C8buVMn8iw32sXvMX1Ht8g_76Rssmp-',

    // Listas de las pantallas (los mismos textos que ya usa la bitácora actual)
    catalogos: {
        tiposRiego: ['Goteo', 'Aspersión', 'Gravedad', 'Manual', 'Otro'],
        razonesRiegoNo: ['Lluvia / suelo húmedo', 'Falta de agua', 'Falla de bomba / equipo', 'Falta de personal', 'Decisión técnica', 'Otro (describir en observaciones)'],
        razonesAplicacionNo: ['Clima / lluvia', 'Falta de producto', 'Falta de personal', 'Decisión técnica', 'Otro (describir en observaciones)'],
        etapas: ['VE', 'V0', 'V1', 'V2', 'V3', 'V4', 'V5-V6', 'V6-V7', 'V7-V9', 'V9-V10', 'V11-V12', 'VT', 'R1-R2', 'R3-R4'],
        tiposVivero: ['Self', 'Cross'],
        motivosAnulacion: ['Duplicado', 'Vivero equivocado', 'Fecha equivocada', 'Error de captura', 'Otro']
    }
};