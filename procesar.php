<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');

$accion = $_GET['accion'] ?? '';

switch($accion) {
    case 'cargarDatos':
        cargarDatosCSV();
        break;
    case 'obtenerPais':
        $pais = $_GET['pais'] ?? '';
        obtenerDatosPais($pais);
        break;
    default:
        echo json_encode(['success' => false, 'error' => 'Acción no válida']);
        break;
}

/**
 * Devuelve la ruta al primer CSV encontrado en la carpeta data.
 * Lanza excepción si no encuentra ninguno.
 */
function getCsvPath(): string
{
    $dir = __DIR__ . '/data';
    if (!is_dir($dir)) {
        throw new Exception("Carpeta data no existe: " . $dir);
    }

    // Buscar cualquier archivo .csv (ignorando mayúsc/minúsc en Windows)
    $files = glob($dir . '/*.csv');
    if (empty($files)) {
        // Intenta con otros nombres comunes
        $candidates = [
            $dir . '/dataBaseAplicacionWeb.csv',
            $dir . '/databaseAplicacionWeb.csv',
            $dir . '/dataBaseAplicacionWeb.CSV',
            $dir . '/databaseAplicacionWeb.CSV'
        ];
        foreach ($candidates as $c) {
            if (file_exists($c)) return $c;
        }
        throw new Exception("No se encontró ningún archivo CSV en: " . $dir);
    }

    return $files[0];
}

function cargarDatosCSV() {
    try {
        $archivoCSV = getCsvPath();

        if (!is_readable($archivoCSV)) {
            throw new Exception("Archivo CSV encontrado pero no legible: " . $archivoCSV);
        }

        $resultado = procesarCSV($archivoCSV);

        echo json_encode([
            'success' => true,
            'csvPath' => $archivoCSV,
            'dataCount' => count($resultado['datos']),
            'paisesCount' => count($resultado['paises']),
            'data' => $resultado['datos'],
            'paises' => $resultado['paises'],
            'años' => $resultado['años'],
            'totalPaises' => count($resultado['paises']),
            'primerAño' => count($resultado['años']) ? min($resultado['años']) : null,
            'ultimoAño' => count($resultado['años']) ? max($resultado['años']) : null
        ]);

    } catch (Exception $e) {
        error_log("[procesar.php] Error cargarDatosCSV: " . $e->getMessage());
        echo json_encode([
            'success' => false,
            'error' => $e->getMessage()
        ]);
    }
}

function procesarCSV($archivo) {
    $datos = [];
    $paises = [];
    $años = [];

    if (($handle = fopen($archivo, "r")) !== FALSE) {
        $encabezados = fgetcsv($handle, 0, ",");
        if ($encabezados === false) {
            fclose($handle);
            throw new Exception("CSV vacío o encabezados no válidos: " . $archivo);
        }

        for ($i = 1; $i < count($encabezados); $i++) {
            $años[] = intval($encabezados[$i]);
        }

        while (($fila = fgetcsv($handle, 0, ",")) !== FALSE) {
            if (count($fila) === 0) continue;
            $pais = $fila[0] ?? '';
            if (trim($pais) === '') continue;
            $paises[] = $pais;

            for ($i = 1; $i < count($fila); $i++) {
                $año = $encabezados[$i] ?? null;
                $valor = $fila[$i] ?? null;
                if ($año === null) continue;
                if ($valor !== null && $valor !== '' && is_numeric($valor)) {
                    $datos[] = [
                        'pais' => $pais,
                        'año' => intval($año),
                        'valor' => floatval($valor)
                    ];
                }
            }
        }
        fclose($handle);
    } else {
        throw new Exception("No se pudo abrir el archivo CSV: " . $archivo);
    }

    $paises = array_values(array_unique($paises));
    sort($paises);

    return [
        'datos' => $datos,
        'paises' => $paises,
        'años' => $años
    ];
}

function obtenerDatosPais($pais) {
    try {
        $archivoCSV = getCsvPath();

        if (!is_readable($archivoCSV)) {
            throw new Exception("Archivo CSV encontrado pero no legible: " . $archivoCSV);
        }

        $datosPais = [];

        if (($handle = fopen($archivoCSV, "r")) !== FALSE) {
            $encabezados = fgetcsv($handle, 0, ",");
            while (($fila = fgetcsv($handle, 0, ",")) !== FALSE) {
                $nombrePais = $fila[0] ?? '';
                if ($nombrePais === $pais) {
                    for ($i = 1; $i < count($fila); $i++) {
                        $año = $encabezados[$i] ?? null;
                        $valor = $fila[$i] ?? null;
                        if ($año === null) continue;
                        if ($valor !== null && $valor !== '' && is_numeric($valor)) {
                            $datosPais[] = [
                                'año' => intval($año),
                                'valor' => floatval($valor)
                            ];
                        }
                    }
                    break;
                }
            }
            fclose($handle);
        }

        echo json_encode([
            'success' => true,
            'csvPath' => $archivoCSV,
            'data' => $datosPais,
            'pais' => $pais
        ]);

    } catch (Exception $e) {
        error_log("[procesar.php] Error obtenerDatosPais: " . $e->getMessage());
        echo json_encode([
            'success' => false,
            'error' => $e->getMessage()
        ]);
    }
}
