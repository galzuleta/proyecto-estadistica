// script.js - AnalyticsPro Dashboard
const ENDPOINT = "procesar.php?accion=cargarDatos";

// estado global
let datos = [];
let paises = [];
let anios = [];
let ultimoFiltro = { type: null, descripcion: '' };
let ultimoResultado = [];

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
    
    // Event listeners para descarga de gráficos
    document.querySelectorAll('.btn-icon').forEach(btn => {
        btn.addEventListener('click', function() {
            const chartId = this.getAttribute('data-chart');
            descargarGrafico(chartId);
        });
    });

    // Enter para buscar
    document.getElementById('paisInput').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') buscarPorTexto();
    });
}

// Cargar datos del servidor
async function cargarDatos(){
    try {
        setLoading(true);
        const res = await fetch(ENDPOINT);
        const json = await res.json();
        
        if (!json.success) throw new Error(json.error || "Error cargando datos");
        
        // Mapeo correcto de datos según la estructura de tu BD
        datos = json.data.map(d => ({
            pais: d.pais,
            año: Number(d.año),
            valor: Number(d.valor)
        }));
        
        paises = json.paises ? json.paises.slice() : [];
        anios = json.años ? Array.from(new Set(json.años.map(y => Number(y)))).sort((a,b)=>a-b) : [];

        poblarSelects();
        
        // Ocultar la ruta completa del CSV, mostrar solo el nombre del archivo
        const csvPath = json.csvPath || '';
        const fileName = csvPath.split('/').pop() || csvPath.split('\\').pop() || 'dataset.csv';
        document.getElementById('metaDataset').textContent = fileName;
        
        document.getElementById('metaPaises').textContent = paises.length;
        document.getElementById('metaAnios').textContent = anios.length ? `${Math.min(...anios)} - ${Math.max(...anios)}` : '--';
        
        console.log('✅ Datos cargados:', datos.length);
        console.log('✅ Países:', paises.length);
        console.log('✅ Años:', anios.length);
        
    } catch (err) {
        mostrarNotificacion("Error cargando datos: " + err.message, 'error');
        console.error('Error detallado:', err);
    } finally {
        setLoading(false);
    }
}

function poblarSelects(){
    const selects = [
        'paisComp1', 'paisComp2', 'paisFiltroAnios', 'anioComp1', 'anioComp2', 'anioCompPais'
    ];
    
    // Limpiar selects
    selects.forEach(selectId => {
        const select = document.getElementById(selectId);
        if (select) {
            select.innerHTML = '<option value="">Selecciona...</option>';
        }
    });

    // Poblar países
    paises.forEach(p => {
        const opt1 = document.createElement('option'); 
        opt1.value = p; 
        opt1.textContent = p;
        
        const opt2 = document.createElement('option'); 
        opt2.value = p; 
        opt2.textContent = p;
        
        const opt3 = document.createElement('option'); 
        opt3.value = p; 
        opt3.textContent = p;
        
        if (document.getElementById('paisComp1')) document.getElementById('paisComp1').appendChild(opt1);
        if (document.getElementById('paisComp2')) document.getElementById('paisComp2').appendChild(opt2);
        if (document.getElementById('paisFiltroAnios')) document.getElementById('paisFiltroAnios').appendChild(opt3);
    });

    // Poblar años
    anios.forEach(a => {
        const o1 = document.createElement('option'); 
        o1.value = a; 
        o1.textContent = a;
        
        const o2 = document.createElement('option'); 
        o2.value = a; 
        o2.textContent = a;
        
        const o3 = document.createElement('option'); 
        o3.value = a; 
        o3.textContent = a;
        
        if (document.getElementById('anioComp1')) document.getElementById('anioComp1').appendChild(o1);
        if (document.getElementById('anioComp2')) document.getElementById('anioComp2').appendChild(o2);
        if (document.getElementById('anioCompPais')) document.getElementById('anioCompPais').appendChild(o3);
    });
}

// Funciones de búsqueda y comparación
function mostrarSugerencias(texto){
    const cont = document.getElementById('sugerencias');
    if (!cont) return;
    
    cont.innerHTML = '';
    if (!texto || texto.trim().length < 2) {
        cont.classList.add('hidden');
        return;
    }
    
    const q = texto.trim().toLowerCase();
    const matches = paises.filter(p => p.toLowerCase().includes(q));
    
    if (matches.length === 0) {
        cont.innerHTML = '<div class="sugerencia-item">No se encontraron países</div>';
    } else {
        cont.innerHTML = matches.map(p => 
            `<div class="sugerencia-item" data-pais="${escapeHtml(p)}">
                <i class="fas fa-globe-americas"></i> ${p}
            </div>`
        ).join('');
        
        cont.innerHTML += `
            <div class="sugerencia-item info">
                <i class="fas fa-info-circle"></i> 
                ${matches.length} países encontrados
            </div>
        `;
    }
    
    cont.classList.remove('hidden');
    
    cont.querySelectorAll('.sugerencia-item:not(.info)').forEach(el => {
        el.addEventListener('click', (e) => {
            const pais = e.currentTarget.getAttribute('data-pais');
            document.getElementById('paisInput').value = pais;
            cont.classList.add('hidden');
            buscarPorTexto();
        });
    });
}

function escapeHtml(s){ 
    if (!s) return '';
    return s.replace(/&/g,'&amp;')
            .replace(/</g,'&lt;')
            .replace(/>/g,'&gt;')
            .replace(/"/g,'&quot;')
            .replace(/'/g,'&#039;'); 
}

function buscarPorTexto(){
    const q = document.getElementById('paisInput').value.trim();
    const anio1 = document.getElementById('anioComp1').value;
    const anio2 = document.getElementById('anioComp2').value;

    // Permitir búsqueda solo por años sin necesidad de país
    if (!q && (!anio1 && !anio2)) { 
        mostrarNotificacion('Escribe el nombre del país o selecciona al menos un año para buscar.', 'error');
        return; 
    }

    let resultados = [];
    let titulo = 'Resultados';

    // CASO: Solo años (sin país)
    if (!q && (anio1 || anio2)) {
        if (anio1 && anio2) {
            resultados = datos.filter(d => d.año === Number(anio1) || d.año === Number(anio2));
            titulo = `Años: ${anio1} y ${anio2}`;
            ultimoFiltro = { type: 'filtro_anios', descripcion: `anios_${anio1}_${anio2}` };
        } else if (anio1) {
            resultados = datos.filter(d => d.año === Number(anio1));
            titulo = `Año: ${anio1}`;
            ultimoFiltro = { type: 'filtro_anios', descripcion: `anio_${anio1}` };
        } else if (anio2) {
            resultados = datos.filter(d => d.año === Number(anio2));
            titulo = `Año: ${anio2}`;
            ultimoFiltro = { type: 'filtro_anios', descripcion: `anio_${anio2}` };
        }
    } 
    // CASO: País con/sin años
    else if (q) {
        const encontrado = paises.find(p => p.toLowerCase() === q.toLowerCase()) ||
                                paises.find(p => p.toLowerCase().includes(q.toLowerCase()));
        if (!encontrado) { 
            mostrarNotificacion('País no encontrado. Revisa la ortografía.', 'error');
            return; 
        }
        
        resultados = datos.filter(d => d.pais === encontrado);
        if (anio1) resultados = resultados.filter(r => r.año === Number(anio1));
        if (anio2) resultados = resultados.filter(r => r.año === Number(anio2));
        
        titulo = `País: ${encontrado}`;
        if (anio1 || anio2) {
            titulo += ` - Años: ${anio1 || ''}${anio1 && anio2 ? ' y ' : ''}${anio2 || ''}`;
        }
        
        ultimoFiltro = { type: 'pais', descripcion: encontrado + (anio1 || anio2 ? `_anios_${anio1 || ''}_${anio2 || ''}` : '') };
    }

    if (resultados.length === 0) {
        mostrarNotificacion('No se encontraron datos con los filtros seleccionados.', 'error');
        return;
    }

    mostrarResultados(resultados, titulo);
}

function compararPaises(){
    const p1 = document.getElementById('paisComp1').value;
    const p2 = document.getElementById('paisComp2').value;
    if (!p1 || !p2) { 
        mostrarNotificacion('Selecciona dos países para comparar.', 'error');
        return; 
    }
    if (p1 === p2) { 
        mostrarNotificacion('Selecciona países diferentes.', 'error');
        return; 
    }

    const anioPais = document.getElementById('anioCompPais').value;
    let datos1 = datos.filter(d => d.pais === p1);
    let datos2 = datos.filter(d => d.pais === p2);

    if (anioPais) {
        datos1 = datos1.filter(d => d.año === Number(anioPais));
        datos2 = datos2.filter(d => d.año === Number(anioPais));
    }

    if (datos1.length === 0 || datos2.length === 0) { 
        mostrarNotificacion('No hay datos suficientes para la comparación.', 'error');
        return; 
    }

    const combinado = [...datos1, ...datos2];
    mostrarResultadosComparativos(combinado, `Comparación: ${p1} vs ${p2}`, [p1, p2]);
    ultimoFiltro = { type: 'comparacion_paises', descripcion: `${p1}_vs_${p2}` };
}

function compararAnios(){
    const y1 = document.getElementById('anioComp1').value;
    const y2 = document.getElementById('anioComp2').value;
    if (!y1 || !y2) { 
        mostrarNotificacion('Selecciona dos años para comparar.', 'error');
        return; 
    }
    if (y1 === y2) { 
        mostrarNotificacion('Selecciona años diferentes.', 'error');
        return; 
    }

    const paisesFiltro = Array.from(document.getElementById('paisFiltroAnios').selectedOptions).map(o => o.value);
    let datosY1 = datos.filter(d => d.año === Number(y1));
    let datosY2 = datos.filter(d => d.año === Number(y2));
    
    if (paisesFiltro.length > 0 && paisesFiltro[0] !== "") {
        datosY1 = datosY1.filter(d => paisesFiltro.includes(d.pais));
        datosY2 = datosY2.filter(d => paisesFiltro.includes(d.pais));
    }

    if (datosY1.length === 0 || datosY2.length === 0) { 
        mostrarNotificacion('No hay datos suficientes para comparar esos años con los filtros seleccionados.', 'error');
        return; 
    }

    const combinado = [...datosY1, ...datosY2];
    mostrarResultadosComparativos(combinado, `Comparación Años: ${y1} vs ${y2}`, [`Año ${y1}`, `Año ${y2}`]);
    ultimoFiltro = { type: 'comparacion_anios', descripcion: `${y1}_vs_${y2}` };
}

// Función para mostrar resultados con estadísticas comparativas
function mostrarResultadosComparativos(arr, titulo, grupos) {
    const ordenado = arr.slice().sort((a,b) => a.año - b.año);
    ultimoResultado = ordenado.map(o => ({pais: o.pais, año: o.año, valor: o.valor}));

    // Mostrar sección de resultados
    document.getElementById('resultsSection').classList.remove('hidden');
    document.getElementById('tituloResultados').textContent = titulo;

    // Calcular estadísticas globales
    const valores = ordenado.map(r => r.valor).filter(v => !isNaN(v));
    const stats = calcularEstadisticas(valores);

    // Mostrar TODAS las estadísticas globales
    const resumen = document.getElementById('statsResumen');
    resumen.innerHTML = `
        <div class="stat-card">
            <div class="stat-value" title="${stats.max}">${formatoNum(stats.max)}</div>
            <div class="stat-label">Máximo</div>
        </div>
        <div class="stat-card">
            <div class="stat-value" title="${stats.min}">${formatoNum(stats.min)}</div>
            <div class="stat-label">Mínimo</div>
        </div>
        <div class="stat-card">
            <div class="stat-value" title="${stats.sum}">${formatoNum(stats.sum)}</div>
            <div class="stat-label">Suma Total</div>
        </div>
        <div class="stat-card">
            <div class="stat-value" title="${stats.mean}">${formatoNum(stats.mean)}</div>
            <div class="stat-label">Promedio</div>
        </div>
        <div class="stat-card">
            <div class="stat-value" title="${stats.mode}">${formatMode(stats.mode)}</div>
            <div class="stat-label">Moda</div>
        </div>
        <div class="stat-card">
            <div class="stat-value" title="${stats.variance}">${formatSmall(stats.variance)}</div>
            <div class="stat-label">Varianza</div>
        </div>
        <div class="stat-card">
            <div class="stat-value" title="${stats.std}">${formatSmall(stats.std)}</div>
            <div class="stat-label">Desviación Estándar</div>
        </div>
    `;

    // Calcular y mostrar estadísticas comparativas por grupo
    const statsComparativas = calcularEstadisticasComparativas(arr, grupos);
    mostrarEstadisticasComparativas(statsComparativas, grupos);

    // Actualizar tabla
    const tbody = document.getElementById('tablaBody');
    tbody.innerHTML = ordenado.map(r => 
        `<tr>
            <td>${r.año}</td>
            <td>${escapeHtml(r.pais)}</td>
            <td>${formatoNum(r.valor)}</td>
        </tr>`
    ).join('');

    // Generar gráficos
    generarLineChart(ordenado, stats);
    generarScatter(ordenado, stats);
    generarHist(ordenado, stats);
}

// Función para calcular estadísticas comparativas
function calcularEstadisticasComparativas(datos, grupos) {
    const resultado = {};
    
    grupos.forEach(grupo => {
        let datosFiltrados;
        
        if (grupo.startsWith('Año ')) {
            // Es un año
            const anio = parseInt(grupo.replace('Año ', ''));
            datosFiltrados = datos.filter(d => d.año === anio);
        } else {
            // Es un país
            datosFiltrados = datos.filter(d => d.pais === grupo);
        }
        
        const valores = datosFiltrados.map(d => d.valor).filter(v => !isNaN(v));
        resultado[grupo] = calcularEstadisticas(valores);
    });
    
    return resultado;
}

// Función para mostrar estadísticas comparativas
function mostrarEstadisticasComparativas(statsComparativas, grupos) {
    const container = document.getElementById('statsComparison');
    const comparativeSection = document.getElementById('comparativeStats');
    
    comparativeSection.classList.remove('hidden');
    
    container.innerHTML = grupos.map(grupo => {
        const stats = statsComparativas[grupo];
        return `
            <div class="country-stats">
                <h4>${grupo}</h4>
                <div class="stat-row">
                    <span class="stat-name">Máximo:</span>
                    <span class="stat-number">${formatoNum(stats.max)}</span>
                </div>
                <div class="stat-row">
                    <span class="stat-name">Mínimo:</span>
                    <span class="stat-number">${formatoNum(stats.min)}</span>
                </div>
                <div class="stat-row">
                    <span class="stat-name">Suma:</span>
                    <span class="stat-number">${formatoNum(stats.sum)}</span>
                </div>
                <div class="stat-row">
                    <span class="stat-name">Promedio:</span>
                    <span class="stat-number">${formatoNum(stats.mean)}</span>
                </div>
                <div class="stat-row">
                    <span class="stat-name">Moda:</span>
                    <span class="stat-number">${formatMode(stats.mode)}</span>
                </div>
                <div class="stat-row">
                    <span class="stat-name">Varianza:</span>
                    <span class="stat-number">${formatSmall(stats.variance)}</span>
                </div>
                <div class="stat-row">
                    <span class="stat-name">Desviación:</span>
                    <span class="stat-number">${formatSmall(stats.std)}</span>
                </div>
            </div>
        `;
    }).join('');
}

// Función principal para mostrar resultados
function mostrarResultados(arr, titulo = 'Resultados'){
    const ordenado = arr.slice().sort((a,b) => a.año - b.año);
    ultimoResultado = ordenado.map(o => ({pais: o.pais, año: o.año, valor: o.valor}));

    document.getElementById('resultsSection').classList.remove('hidden');
    document.getElementById('tituloResultados').textContent = titulo;
    document.getElementById('comparativeStats').classList.add('hidden');

    const valores = ordenado.map(r => r.valor).filter(v => !isNaN(v));
    const stats = calcularEstadisticas(valores);

    // Mostrar TODAS las estadísticas básicas
    const resumen = document.getElementById('statsResumen');
    resumen.innerHTML = `
        <div class="stat-card">
            <div class="stat-value" title="${stats.max}">${formatoNum(stats.max)}</div>
            <div class="stat-label">Máximo</div>
        </div>
        <div class="stat-card">
            <div class="stat-value" title="${stats.min}">${formatoNum(stats.min)}</div>
            <div class="stat-label">Mínimo</div>
        </div>
        <div class="stat-card">
            <div class="stat-value" title="${stats.sum}">${formatoNum(stats.sum)}</div>
            <div class="stat-label">Suma Total</div>
        </div>
        <div class="stat-card">
            <div class="stat-value" title="${stats.mean}">${formatoNum(stats.mean)}</div>
            <div class="stat-label">Promedio</div>
        </div>
        <div class="stat-card">
            <div class="stat-value" title="${stats.mode}">${formatMode(stats.mode)}</div>
            <div class="stat-label">Moda</div>
        </div>
        <div class="stat-card">
            <div class="stat-value" title="${stats.variance}">${formatSmall(stats.variance)}</div>
            <div class="stat-label">Varianza</div>
        </div>
        <div class="stat-card">
            <div class="stat-value" title="${stats.std}">${formatSmall(stats.std)}</div>
            <div class="stat-label">Desviación Estándar</div>
        </div>
    `;

    const tbody = document.getElementById('tablaBody');
    tbody.innerHTML = ordenado.map(r => 
        `<tr>
            <td>${r.año}</td>
            <td>${escapeHtml(r.pais)}</td>
            <td>${formatoNum(r.valor)}</td>
        </tr>`
    ).join('');

    generarLineChart(ordenado, stats);
    generarScatter(ordenado, stats);
    generarHist(ordenado, stats);
}

// Funciones de utilidad
function calcularEstadisticas(vals) {
    if (!vals || vals.length === 0) return {max:0,min:0,sum:0,mean:0,mode:0,variance:0,std:0,count:0};
    const max = Math.max(...vals);
    const min = Math.min(...vals);
    const sum = vals.reduce((a,b)=>a+b,0);
    const mean = vals.length > 0 ? ss.mean(vals) : 0;
    const mode = calcularModa(vals);
    const variance = vals.length>1 ? ss.variance(vals) : 0;
    const std = vals.length>1 ? ss.standardDeviation(vals) : 0;
    return {max,min,sum,mean,mode,variance,std,count:vals.length};
}

function calcularModa(arr){
    try {
        return ss.mode(arr);
    } catch(e){
        const frec = {};
        arr.forEach(v=> frec[v] = (frec[v]||0)+1);
        let maxf=0, mode=null;
        Object.keys(frec).forEach(k => { if (frec[k] > maxf){ maxf=frec[k]; mode=Number(k); }});
        return mode;
    }
}

function formatoNum(n){
    if (n === null || n === undefined || isNaN(n)) return 'N/A';
    
    // Para números muy grandes, usar notación científica
    if (Math.abs(n) >= 1e9) {
        return n.toExponential(2);
    }
    
    // Para números grandes, usar separadores de miles
    if (Math.abs(n) >= 1000) {
        return new Intl.NumberFormat('es-ES', {
            minimumFractionDigits: 0,
            maximumFractionDigits: 0
        }).format(n);
    }
    
    return new Intl.NumberFormat('es-ES', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(n);
}

function formatSmall(n){
    if (n === null || n === undefined || isNaN(n)) return 'N/A';
    
    // Para números muy pequeños o muy grandes en varianza/desviación
    if (Math.abs(n) >= 1e6 || (Math.abs(n) < 1e-6 && n !== 0)) {
        return n.toExponential(2);
    }
    
    return n.toFixed(2);
}

function formatMode(m){
    if (m === null || m === undefined || isNaN(m)) return 'N/A';
    return formatoNum(m);
}

// Funciones de gráficos
function generarLineChart(data, stats){
    const ctx = document.getElementById('lineChart').getContext('2d');
    if (charts.line) charts.line.destroy();

    const grupos = {};
    data.forEach(r => {
        if (!grupos[r.pais]) grupos[r.pais] = [];
        grupos[r.pais].push(r);
    });

    const paisesOrdenados = Object.keys(grupos).sort((a, b) => {
        const sumaA = grupos[a].reduce((sum, d) => sum + d.valor, 0);
        const sumaB = grupos[b].reduce((sum, d) => sum + d.valor, 0);
        return sumaB - sumaA;
    });

    const paisesMostrar = paisesOrdenados.slice(0, 6);
    const datasets = [];
    const paleta = ['#4361ee', '#3a0ca3', '#7209b7', '#f72585', '#4cc9f0', '#4895ef'];

    paisesMostrar.forEach((pais, i) => {
        const serie = grupos[pais].slice().sort((a, b) => a.año - b.año);
        
        datasets.push({
            label: pais,
            data: serie.map(s => ({x: s.año, y: s.valor})),
            borderColor: paleta[i],
            backgroundColor: paleta[i] + '20',
            borderWidth: 3,
            tension: 0.4,
            fill: false
        });
    });

    charts.line = new Chart(ctx, {
        type: 'line',
        data: { datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom' },
                tooltip: { mode: 'index', intersect: false }
            },
            scales: {
                x: { 
                    type: 'linear', 
                    title: { display: true, text: 'Año' },
                    ticks: {
                        callback: function(value) {
                            return value;
                        }
                    }
                },
                y: { 
                    title: { display: true, text: 'Valor' },
                    ticks: {
                        callback: function(value) {
                            return formatoNum(value);
                        }
                    }
                }
            }
        }
    });
}

function generarScatter(data, stats){
    const ctx = document.getElementById('scatterChart').getContext('2d');
    if (charts.scatter) charts.scatter.destroy();

    // Crear datos para scatter plot - dispersión de todos los puntos
    const scatterData = data.map(d => ({
        x: d.año,
        y: d.valor,
        label: `${d.pais} - ${d.año}`
    }));

    charts.scatter = new Chart(ctx, {
        type: 'scatter',
        data: {
            datasets: [{
                label: 'Dispersión de Datos',
                data: scatterData,
                backgroundColor: '#4361ee',
                pointRadius: 6,
                pointHoverRadius: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { 
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const punto = scatterData[context.dataIndex];
                            return `Valor: ${formatoNum(context.raw.y)} - Año: ${context.raw.x}`;
                        }
                    }
                }
            },
            scales: {
                x: { 
                    title: { display: true, text: 'Año' },
                    type: 'linear'
                },
                y: { 
                    title: { display: true, text: 'Valor' },
                    ticks: {
                        callback: function(value) {
                            return formatoNum(value);
                        }
                    }
                }
            }
        }
    });
}

function generarHist(data, stats){
    const ctx = document.getElementById('histChart').getContext('2d');
    if (charts.hist) charts.hist.destroy();

    const vals = data.map(d => d.valor).filter(v => !isNaN(v));
    if (vals.length === 0) return;

    const binCount = Math.min(10, Math.ceil(Math.sqrt(vals.length)));
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const binSize = (max - min) / binCount || 1;
    const bins = Array(binCount).fill(0);
    
    vals.forEach(v => {
        const idx = Math.min(Math.floor((v - min) / binSize), binCount - 1);
        bins[idx]++;
    });

    const labels = bins.map((_, i) => {
        const a = min + i * binSize;
        const b = a + binSize;
        return `${formatoNum(a)} - ${formatoNum(b)}`;
    });

    charts.hist = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{ 
                label: 'Frecuencia', 
                data: bins, 
                backgroundColor: '#4361ee',
                borderColor: '#3a0ca3',
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { 
                y: { 
                    beginAtZero: true, 
                    title: { display: true, text: 'Frecuencia' } 
                }, 
                x: { 
                    title: { display: true, text: 'Rango de Valores' },
                    ticks: {
                        maxRotation: 45,
                        minRotation: 45
                    }
                } 
            }
        }
    });
}

// Función para limpiar filtros completamente
function limpiarFiltros() {
    // Limpiar inputs y selects
    document.getElementById('paisInput').value = '';
    const sugerencias = document.getElementById('sugerencias');
    if (sugerencias) {
        sugerencias.innerHTML = '';
        sugerencias.classList.add('hidden');
    }
    
    // Limpiar selects de comparación
    document.getElementById('paisComp1').selectedIndex = 0;
    document.getElementById('paisComp2').selectedIndex = 0;
    document.getElementById('anioComp1').selectedIndex = 0;
    document.getElementById('anioComp2').selectedIndex = 0;
    document.getElementById('anioCompPais').selectedIndex = 0;
    
    // Limpiar select múltiple
    const paisFiltroAnios = document.getElementById('paisFiltroAnios');
    if (paisFiltroAnios) {
        Array.from(paisFiltroAnios.options).forEach(o => o.selected = false);
    }
    
    // Ocultar resultados
    document.getElementById('resultsSection').classList.add('hidden');
    const comparativeStats = document.getElementById('comparativeStats');
    if (comparativeStats) {
        comparativeStats.classList.add('hidden');
    }
    
    // Limpiar variables globales
    ultimoResultado = [];
    ultimoFiltro = { type: null, descripcion: '' };
    
    // Destruir gráficos
    Object.values(charts).forEach(c => {
        if (c) c.destroy();
    });
    
    // Mostrar mensaje de confirmación
    mostrarNotificacion('Filtros limpiados correctamente', 'success');
}

// Función para exportar reporte completo (tabla + gráficos)
async function exportarReporteCompleto() {
    if (!ultimoResultado || ultimoResultado.length === 0) {
        mostrarNotificacion('No hay datos para exportar', 'error');
        return;
    }

    try {
        setLoading(true);
        
        // Crear workbook
        const wb = XLSX.utils.book_new();
        
        // Hoja 1: Datos de la tabla
        const datosTabla = ultimoResultado.map(r => ({
            'Año': r.año,
            'País': r.pais,
            'Valor': r.valor
        }));
        const wsDatos = XLSX.utils.json_to_sheet(datosTabla);
        XLSX.utils.book_append_sheet(wb, wsDatos, 'Datos');
        
        // Hoja 2: Estadísticas
        const stats = calcularEstadisticas(ultimoResultado.map(r => r.valor));
        const datosStats = [
            { 'Estadística': 'Máximo', 'Valor': stats.max },
            { 'Estadística': 'Mínimo', 'Valor': stats.min },
            { 'Estadística': 'Suma Total', 'Valor': stats.sum },
            { 'Estadística': 'Promedio', 'Valor': stats.mean },
            { 'Estadística': 'Moda', 'Valor': stats.mode },
            { 'Estadística': 'Varianza', 'Valor': stats.variance },
            { 'Estadística': 'Desviación Estándar', 'Valor': stats.std }
        ];
        const wsStats = XLSX.utils.json_to_sheet(datosStats);
        XLSX.utils.book_append_sheet(wb, wsStats, 'Estadísticas');
        
        // Generar nombre del archivo
        const fecha = new Date().toISOString().split('T')[0];
        const hora = new Date().toLocaleTimeString('es-ES', { 
            hour: '2-digit', 
            minute: '2-digit' 
        }).replace(/:/g, '');
        
        let nombre = `Reporte_AnalyticsPro_${fecha}_${hora}.xlsx`;
        if (ultimoFiltro && ultimoFiltro.descripcion) {
            nombre = `Reporte_${ultimoFiltro.descripcion}_${fecha}_${hora}.xlsx`;
        }
        
        // Exportar
        XLSX.writeFile(wb, nombre);
        mostrarNotificacion('Reporte exportado exitosamente', 'success');
        
    } catch (error) {
        console.error('Error exportando reporte:', error);
        mostrarNotificacion('Error al exportar el reporte', 'error');
    } finally {
        setLoading(false);
    }
}

// Función para descargar gráficos individuales
function descargarGrafico(chartId) {
    const canvas = document.getElementById(chartId);
    if (!canvas) {
        mostrarNotificacion('Gráfico no encontrado', 'error');
        return;
    }

    const link = document.createElement('a');
    link.download = `grafico_${chartId}_${new Date().getTime()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    mostrarNotificacion('Gráfico descargado correctamente', 'success');
}

// Función para mostrar notificaciones
function mostrarNotificacion(mensaje, tipo = 'info') {
    // Crear elemento de notificación
    const notificacion = document.createElement('div');
    notificacion.className = `notificacion notificacion-${tipo}`;
    notificacion.innerHTML = `
        <i class="fas fa-${tipo === 'success' ? 'check' : tipo === 'error' ? 'exclamation' : 'info'}-circle"></i>
        <span>${mensaje}</span>
    `;
    
    document.body.appendChild(notificacion);
    
    // Auto-remover después de 4 segundos
    setTimeout(() => {
        notificacion.style.animation = 'slideOutRight 0.3s ease-in';
        setTimeout(() => {
            if (notificacion.parentNode) {
                notificacion.parentNode.removeChild(notificacion);
            }
        }, 300);
    }, 4000);
}

function descargarReporteCompleto(){
    exportarReporteCompleto();
}

function exportarExcel(){
    exportarReporteCompleto();
}