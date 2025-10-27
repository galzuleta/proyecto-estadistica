/* script.js - AnalyticsPro
   Requisitos:
   - load data from procesar.php?accion=cargarDatos
   - search by text + suggestions
   - stats (max,min,sum,mean,mode,var,std)
   - charts: line, histogram, scatter (Chart.js)
   - compare two countries or two years (each filter optional)
   - export shown data to Excel (SheetJS)
*/

const ENDPOINT = "procesar.php?accion=cargarDatos"; // usa tu procesar.php existente

// estado global
let datos = [];           // {pais, año, valor}
let paises = [];          // lista de países
let anios = [];           // lista de años (números)
let ultimoFiltro = { type: null, descripcion: '' }; // info para nombrar excel
let ultimoResultado = []; // array de objetos mostrados actualmente para exportar

// chart instances
let charts = {
    line: null,
    scatter: null,
    hist: null
};

// util: mostrar/ocultar loading
function setLoading(on) {
    document.getElementById('loading').classList.toggle('hidden', !on);
}

// iniciar
document.addEventListener('DOMContentLoaded', () => {
    inicializarUI();
    cargarDatos();
});

function inicializarUI(){
    // botones y eventos
    document.getElementById('btnBuscarTexto').addEventListener('click', () => buscarPorTexto());
    document.getElementById('paisInput').addEventListener('input', (e) => mostrarSugerencias(e.target.value));
    document.getElementById('btnCompararPaises').addEventListener('click', () => compararPaises());
    document.getElementById('btnCompararAnios').addEventListener('click', () => compararAnios());
    document.getElementById('btnLimpiar').addEventListener('click', limpiarFiltros);
    document.getElementById('btnExportar').addEventListener('click', exportarExcel);
}

// Cargar datos del servidor (procesar.php)
async function cargarDatos(){
    try {
        setLoading(true);
        const res = await fetch(ENDPOINT);
        const json = await res.json();
        if (!json.success) throw new Error(json.error || "Error cargando datos");
        datos = json.data.map(d => ({
            pais: d.pais,
            año: Number(d.año),
            valor: Number(d.valor)
        }));
        paises = json.paises.slice();
        anios = Array.from(new Set(json.años.map(y => Number(y)))).sort((a,b)=>a-b);

        // llenar selects
        poblarSelects();
        // meta info
        document.getElementById('metaDataset').textContent = json.csvPath || 'CSV';
        document.getElementById('metaPaises').textContent = paises.length;
        document.getElementById('metaAnios').textContent = anios.length ? `${Math.min(...anios)} - ${Math.max(...anios)}` : '--';
    } catch (err) {
        alert("Error: " + err.message);
        console.error(err);
    } finally {
        setLoading(false);
    }
}

function poblarSelects(){
    const paisComp1 = document.getElementById('paisComp1');
    const paisComp2 = document.getElementById('paisComp2');
    const paisFiltroAnios = document.getElementById('paisFiltroAnios');
    const anioComp1 = document.getElementById('anioComp1');
    const anioComp2 = document.getElementById('anioComp2');

    // limpiar
    [paisComp1,paisComp2,paisFiltroAnios].forEach(s => s.innerHTML = '<option value="">(sin seleccionar)</option>');
    [anioComp1, anioComp2].forEach(s => s.innerHTML = '<option value="">(sin seleccionar)</option>');

    paises.forEach(p => {
        const opt1 = document.createElement('option'); opt1.value = p; opt1.text = p;
        const opt2 = document.createElement('option'); opt2.value = p; opt2.text = p;
        const opt3 = document.createElement('option'); opt3.value = p; opt3.text = p;
        paisComp1.appendChild(opt1);
        paisComp2.appendChild(opt2);
        paisFiltroAnios.appendChild(opt3);
    });

    anios.forEach(a => {
        const o1 = document.createElement('option'); o1.value = a; o1.text = a;
        const o2 = document.createElement('option'); o2.value = a; o2.text = a;
        anioComp1.appendChild(o1);
        anioComp2.appendChild(o2);
    });
}

/* ------------------------------
   BUSCADOR DE PAIS (texto + sugerencias)
   ------------------------------ */
function mostrarSugerencias(texto){
    const cont = document.getElementById('sugerencias');
    cont.innerHTML = '';
    if (!texto || texto.trim().length < 2) return;
    const q = texto.trim().toLowerCase();
    const matches = paises.filter(p => p.toLowerCase().includes(q)).slice(0,8);
    if (matches.length === 0) {
        cont.innerHTML = '<div class="sugerencia-item">No se encontraron países</div>';
        return;
    }
    cont.innerHTML = matches.map(p => `<div class="sugerencia-item" data-pais="${escapeHtml(p)}">${p}</div>`).join('');
    // delegación de eventos
    cont.querySelectorAll('.sugerencia-item').forEach(el => {
        el.addEventListener('click', (e) => {
            const pais = e.currentTarget.getAttribute('data-pais');
            document.getElementById('paisInput').value = pais;
            cont.innerHTML = '';
            buscarPorTexto();
        });
    });
}

function escapeHtml(s){ return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

function buscarPorTexto(){
    const q = document.getElementById('paisInput').value.trim();
    if (!q) { alert('Escribe el nombre del país para buscar.'); return; }
    // buscar país exacto preferente, sino primera coincidencia
    const encontrado = paises.find(p => p.toLowerCase() === q.toLowerCase()) ||
                      paises.find(p => p.toLowerCase().includes(q.toLowerCase()));
    if (!encontrado) { alert('País no encontrado. Revisa la ortografía.'); return; }
    // filtrar datos del país; año opcional (si usuario eligió en campos de comparación de años)
    const anio1 = document.getElementById('anioComp1').value;
    const anio2 = document.getElementById('anioComp2').value;
    let resultados = datos.filter(d => d.pais === encontrado);
    if (anio1) resultados = resultados.filter(r => r.año === Number(anio1));
    if (anio2) resultados = resultados.filter(r => r.año === Number(anio2));
    mostrarResultados(resultados, `País: ${encontrado}`);
    ultimoFiltro = { type: 'pais', descripcion: encontrado };
}

/* ------------------------------
   COMPARAR PAISES
   - ambos países son requeridos (puedes cambiar a >=1 si quieres comparar con dataset completo)
   - años opcionales (si eliges año1 o año2 filtra por ellos)
   ------------------------------ */
function compararPaises(){
    const p1 = document.getElementById('paisComp1').value;
    const p2 = document.getElementById('paisComp2').value;
    if (!p1 || !p2) { alert('Selecciona dos países para comparar.'); return; }
    if (p1 === p2) { alert('Selecciona países diferentes.'); return; }

    const a1 = document.getElementById('anioComp1').value;
    const a2 = document.getElementById('anioComp2').value;

    let datos1 = datos.filter(d => d.pais === p1);
    let datos2 = datos.filter(d => d.pais === p2);
    if (a1) datos1 = datos1.filter(d => d.año === Number(a1));
    if (a2) datos2 = datos2.filter(d => d.año === Number(a2));

    if (datos1.length === 0 || datos2.length === 0) { alert('No hay datos suficientes para la comparación.'); return; }

    // crear dataset combinado para graficar y tabla
    const combinado = [...datos1.map(d=>({pais:p1,...d})), ...datos2.map(d=>({pais:p2,...d}))];
    mostrarResultados(combinado, `Comparación: ${p1} vs ${p2}`);
    ultimoFiltro = { type: 'comparacion_paises', descripcion: `${p1}_vs_${p2}` };
}

/* ------------------------------
   COMPARAR AÑOS
   - require dos años
   - país(es) opcionales (multi-select)
   ------------------------------ */
function compararAnios(){
    const y1 = document.getElementById('anioComp1').value;
    const y2 = document.getElementById('anioComp2').value;
    if (!y1 || !y2) { alert('Selecciona dos años para comparar.'); return; }
    if (y1 === y2) { alert('Selecciona años diferentes.'); return; }

    const paisesFiltro = Array.from(document.getElementById('paisFiltroAnios').selectedOptions).map(o=>o.value);

    let datosY1 = datos.filter(d => d.año === Number(y1));
    let datosY2 = datos.filter(d => d.año === Number(y2));
    if (paisesFiltro.length) {
        datosY1 = datosY1.filter(d => paisesFiltro.includes(d.pais));
        datosY2 = datosY2.filter(d => paisesFiltro.includes(d.pais));
    }

    if (datosY1.length === 0 || datosY2.length === 0) { alert('No hay datos suficientes para comparar esos años con los filtros seleccionados.'); return; }

    // combinamos y usamos "pais" como serie para plot comparativo por países
    const combinado = [...datosY1.map(d=>({...d, etiqueta:`${d.pais} (${y1})`})), ...datosY2.map(d=>({...d, etiqueta:`${d.pais} (${y2})`}))];
    mostrarResultados(combinado, `Comparación Años: ${y1} vs ${y2}`);
    ultimoFiltro = { type: 'comparacion_anios', descripcion: `${y1}_vs_${y2}` };
}

/* ------------------------------
   Mostrar resultados: estadísticas + charts + tabla
   Recibe: arreglo de objetos como {pais, año, valor} (o con propiedades extra)
   ------------------------------ */
function mostrarResultados(arr, titulo = 'Resultados'){
    // ordenar por año
    const ordenado = arr.slice().sort((a,b)=> a.año - b.año);
    ultimoResultado = ordenado.map(o => ({pais:o.pais, año:o.año, valor:o.valor}));

    // Stats globales del conjunto mostrado (sobre todos los valores)
    const valores = ordenado.map(r => r.valor).filter(v => !isNaN(v));
    const stats = calcularEstadisticas(valores);

    // UI
    document.getElementById('resultadosSection').classList.remove('hidden');
    document.getElementById('tituloResultados').textContent = titulo;

    // resumen estadístico (máximo, mínimo, suma, promedio, moda, varianza, desv)
    const resumen = document.getElementById('statsResumen');
    resumen.innerHTML = `
        <div class="stat-card">Máx: ${formatoNum(stats.max)}</div>
        <div class="stat-card">Mín: ${formatoNum(stats.min)}</div>
        <div class="stat-card">Suma: ${formatoNum(stats.sum)}</div>
        <div class="stat-card">Prom: ${formatoNum(stats.mean)}</div>
        <div class="stat-card">Moda: ${formatMode(stats.mode)}</div>
        <div class="stat-card">Var: ${formatSmall(stats.variance)}</div>
        <div class="stat-card">Desv: ${formatSmall(stats.std)}</div>
    `;

    // rellenar tabla
    const tbody = document.getElementById('tablaBody');
    tbody.innerHTML = ordenado.map(r => `<tr><td>${r.año}</td><td>${escapeHtml(r.pais)}</td><td>${formatoNum(r.valor)}</td></tr>`).join('');

    // charts
    generarLineChart(ordenado, stats);
    generarScatter(ordenado, stats);
    generarHist(ordenado, stats);
}

/* ------------------------------
   Estadísticas (usa simple-statistics global ss)
   ------------------------------ */
function calcularEstadisticas(vals) {
    if (!vals || vals.length === 0) return {max:null,min:null,sum:0,mean:null,mode:null,variance:null,std:null,count:0};
    const max = Math.max(...vals);
    const min = Math.min(...vals);
    const sum = vals.reduce((a,b)=>a+b,0);
    const mean = ss.mean(vals);
    const mode = calcularModa(vals);
    const variance = vals.length>1 ? ss.variance(vals) : 0;
    const std = vals.length>1 ? ss.standardDeviation(vals) : 0;
    return {max,min,sum,mean,mode,variance,std,count:vals.length};
}
function calcularModa(arr){
    // ss.mode throws if multimodal; usar nuestro cálculo que devuelve una moda (o null)
    try {
        return ss.mode(arr);
    } catch(e){
        // calculo manual: frecuencia y devolver el valor con mayor freq
        const frec = {};
        arr.forEach(v=> frec[v] = (frec[v]||0)+1);
        let maxf=0, mode=null;
        Object.keys(frec).forEach(k => { if (frec[k] > maxf){ maxf=frec[k]; mode=Number(k); }});
        return mode;
    }
}

/* ------------------------------
   Formateo numérico
   ------------------------------ */
function formatoNum(n){
    if (n === null || n === undefined || isNaN(n)) return 'N/A';
    return new Intl.NumberFormat('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n);
}
function formatSmall(n){
    if (n === null || n === undefined || isNaN(n)) return 'N/A';
    return n.toFixed(2);
}
function formatMode(m){
    if (m === null || m === undefined || isNaN(m)) return 'N/A';
    return formatoNum(m);
}

/* ------------------------------
   Charts
   - Line: series por país (agrupa por pais)
   - Scatter: año vs valor (puntos)
   - Hist: bins
   Resaltamos punto max y min (si aplican) cambiando puntos individuales.
   ------------------------------ */
function generarLineChart(data, stats){
    const ctx = document.getElementById('lineChart').getContext('2d');
    if (charts.line) charts.line.destroy();

    // agrupar por país
    const grupos = {};
    data.forEach(r => {
        if (!grupos[r.pais]) grupos[r.pais] = [];
        grupos[r.pais].push(r);
    });

    const datasets = [];
    const paleta = generarPaleta(Object.keys(grupos).length);
    let i=0;
    for (const pais in grupos){
        const serie = grupos[pais].slice().sort((a,b)=>a.año-b.año);
        const labels = serie.map(s=>s.año);
        const dataPoints = serie.map(s => s.valor);
        // build point styles to highlight max/min
        const pointBg = dataPoints.map(v => v === stats.max ? paleta[i] : paleta[i]+'88');
        const pointRadius = dataPoints.map(v => v === stats.max || v === stats.min ? 6 : 3);

        datasets.push({
            label: pais,
            data: serie.map(s => ({x:s.año, y:s.valor})),
            borderColor: paleta[i],
            backgroundColor: paleta[i] + '22',
            tension: 0.25,
            pointBackgroundColor: pointBg,
            pointRadius: pointRadius,
            showLine: true,
        });
        i++;
    }

    charts.line = new Chart(ctx, {
        type: 'line',
        data: { datasets },
        options: {
            parsing: false,
            normalized: true,
            plugins: {
                legend: { position: 'bottom' },
                tooltip: { mode: 'nearest', intersect: false }
            },
            scales: {
                x: { type: 'linear', title: { display:true, text:'Año' }, ticks: {precision:0} },
                y: { title: { display:true, text:'Valor' } }
            }
        }
    });
}

function generarScatter(data, stats){
    const ctx = document.getElementById('scatterChart').getContext('2d');
    if (charts.scatter) charts.scatter.destroy();

    // usar colores por país
    const grupos = {};
    data.forEach(r => {
        const key = r.pais || 'N/A';
        if (!grupos[key]) grupos[key] = [];
        grupos[key].push(r);
    });
    const paleta = generarPaleta(Object.keys(grupos).length);
    let i=0;
    const datasets = [];
    for (const key in grupos){
        const puntos = grupos[key].map(p => ({
            x: p.año,
            y: p.valor,
            pais: p.pais
        }));
        // highlight max/min by increasing radius and color
        datasets.push({
            label: key,
            data: puntos,
            pointRadius: puntos.map(p => p.y === stats.max || p.y === stats.min ? 7 : 4),
            pointBackgroundColor: puntos.map(p => p.y === stats.max ? '#16a34a' : (p.y === stats.min ? '#ef4444' : paleta[i])),
            showLine: false
        });
        i++;
    }

    charts.scatter = new Chart(ctx, {
        type: 'scatter',
        data: { datasets },
        options: {
            plugins: { legend:{ position:'bottom' }, tooltip:{ callbacks:{ label(ctx){ return `${ctx.raw.pais || ''} — ${ctx.raw.x}: ${formatoNum(ctx.raw.y)}` } } } },
            scales: {
                x: { title:{ display:true, text:'Año' }, ticks:{precision:0} },
                y: { title:{ display:true, text:'Valor' } }
            }
        }
    });
}

function generarHist(data, stats){
    const ctx = document.getElementById('histChart').getContext('2d');
    if (charts.hist) charts.hist.destroy();

    const vals = data.map(d => d.valor).filter(v=>!isNaN(v));
    if (vals.length === 0) return;
    const binCount = Math.min(12, Math.ceil(Math.sqrt(vals.length))); // regla simple
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const binSize = (max - min) / binCount || 1;
    const bins = Array(binCount).fill(0);
    vals.forEach(v => {
        const idx = Math.min(Math.floor((v - min)/binSize), binCount-1);
        bins[idx] = bins[idx] + 1;
    });
    const labels = bins.map((_,i) => {
        const a = min + i*binSize;
        const b = a + binSize;
        return `${a.toFixed(2)} - ${b.toFixed(2)}`;
    });

    charts.hist = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{ label:'Frecuencia', data: bins, backgroundColor:'#8e44ad88', borderColor:'#8e44ad' }]
        },
        options: {
            plugins: { legend:{ display:false } },
            scales: { y:{ beginAtZero:true, title:{display:true, text:'Frecuencia'} }, x:{ title:{display:true, text:'Rango de valores'} } }
        }
    });
}

/* ------------------------------
   Exportar XLSX (SheetJS)
   - usa ultimoResultado para exportar
   - nombre de archivo según ultimoFiltro
   ------------------------------ */
function exportarExcel(){
    if (!ultimoResultado || ultimoResultado.length === 0) { alert('No hay datos para exportar.'); return; }
    const data = ultimoResultado.map(r => ({País: r.pais, Año: r.año, Valor: r.valor}));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Datos');

    // Generar nombre de archivo
    let nombre = 'AnalisisDatos';
    if (ultimoFiltro && ultimoFiltro.type){
        if (ultimoFiltro.type === 'pais') nombre = `Datos_${ultimoFiltro.descripcion}`;
        else if (ultimoFiltro.type === 'comparacion_paises') nombre = `Comparacion_Paises_${ultimoFiltro.descripcion}`;
        else if (ultimoFiltro.type === 'comparacion_anios') nombre = `Comparacion_Anios_${ultimoFiltro.descripcion}`;
    }
    nombre = nombre.replace(/\s+/g,'_') + '.xlsx';
    XLSX.writeFile(wb, nombre);
}

/* ------------------------------
   Utilidades
   ------------------------------ */
function limpiarFiltros(){
    document.getElementById('paisInput').value = '';
    document.getElementById('sugerencias').innerHTML = '';
    document.getElementById('paisComp1').selectedIndex = 0;
    document.getElementById('paisComp2').selectedIndex = 0;
    document.getElementById('anioComp1').selectedIndex = 0;
    document.getElementById('anioComp2').selectedIndex = 0;
    Array.from(document.getElementById('paisFiltroAnios').options).forEach(o => o.selected = false);
    document.getElementById('resultadosSection').classList.add('hidden');
    ultimoResultado = [];
    ultimoFiltro = { type:null, descripcion:'' };
    // destroy charts
    Object.values(charts).forEach(c => { if (c) c.destroy(); });
}

function generarPaleta(n) {
    // devuelve n colores hex; simple aproximación
    const base = ['#2d89ef','#ff7a59','#16a34a','#ffc107','#8e44ad','#e67e22','#06b6d4','#ef4444','#0ea5a4'];
    if (n <= base.length) return base.slice(0,n);
    const out = [];
    for (let i=0;i<n;i++) out.push(base[i%base.length]);
    return out;
}


