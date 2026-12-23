@echo off
setlocal
set "MIGRADOR_BAT=%~f0"
powershell.exe -NoLogo -NoProfile -STA -Command "$t=[IO.File]::ReadAllText($env:MIGRADOR_BAT); $m='#<POWERSHELL>'; $i=$t.LastIndexOf($m); if($i -lt 0){exit 1}; & ([scriptblock]::Create($t.Substring($i+$m.Length)))"
set "RESULTADO=%ERRORLEVEL%"
echo.
echo Pulse una tecla para cerrar esta ventana.
pause >nul
exit /b %RESULTADO%
#<POWERSHELL>
$ErrorActionPreference = 'Stop'
$puntero = [IntPtr]::Zero
try {
    $raiz = Split-Path -Parent $env:MIGRADOR_BAT
    $script = Join-Path $raiz 'scripts\migrar-clientes-reordenados.js'
    if (-not (Test-Path -LiteralPath $script -PathType Leaf)) {
        throw 'No se encuentra el script. Guarda este archivo en la raiz del proyecto.'
    }

    $node = Get-Command node.exe -ErrorAction SilentlyContinue
    if (-not $node) {
        throw 'No se encuentra Node.js. Instala Node.js 18 o posterior y vuelve a abrir este archivo.'
    }
    $version = & $node.Source --version
    if ($LASTEXITCODE -ne 0 -or -not ($version -match '^v(\d+)\.')) {
        throw 'Se necesita Node.js 18 o posterior.'
    }
    if ([int]$Matches[1] -lt 18) {
        throw 'Se necesita Node.js 18 o posterior.'
    }

    Add-Type -AssemblyName System.Windows.Forms
    $selector = New-Object System.Windows.Forms.OpenFileDialog
    $selector.Title = 'Selecciona el CSV corregido en UTF-8'
    $selector.Filter = 'Archivos CSV (*.csv)|*.csv'
    $selector.CheckFileExists = $true
    try {
        if ($selector.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) {
            Write-Host 'Operacion cancelada. No se han escrito datos.'
            exit 0
        }
        $csv = $selector.FileName
    } finally {
        $selector.Dispose()
    }

    Write-Host 'La clave no se mostrara mientras la escribes.'
    $claveSegura = Read-Host 'Introduce la Secret key de Supabase' -AsSecureString
    $puntero = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($claveSegura)
    $env:SUPABASE_SERVICE_ROLE_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($puntero)
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($puntero)
    $puntero = [IntPtr]::Zero
    $claveSegura.Dispose()
    if ([string]::IsNullOrWhiteSpace($env:SUPABASE_SERVICE_ROLE_KEY)) {
        throw 'La clave esta vacia. No se han escrito datos.'
    }

    $env:SUPABASE_URL = 'https://lrwrspbfjxjnokjbylic.supabase.co'
    $env:CLIENTES_TABLA = 'clientes_reordenados'
    $env:CLIENTES_REORDENADOS_FILE = $csv
    Write-Host ''
    Write-Host 'Ejecutando simulacion; no se escribiran datos...'
    & $node.Source $script $csv '--dry-run'
    if ($LASTEXITCODE -ne 0) {
        throw 'La simulacion ha fallado. No se ejecutara la migracion real.'
    }

    Write-Host ''
    Write-Host 'Revisa el resumen anterior antes de continuar.'
    $confirmacion = Read-Host 'Escribe SI para ejecutar la migracion real; cualquier otra respuesta cancela'
    if ($confirmacion -cne 'SI') {
        Write-Host 'Migracion cancelada. No se han escrito datos.'
        exit 0
    }
    Write-Host ''
    Write-Host 'Ejecutando migracion real...'
    & $node.Source $script $csv
    if ($LASTEXITCODE -ne 0) {
        throw 'La migracion ha fallado. Es posible que se hayan aplicado lotes anteriores; revisa el mensaje.'
    }
} catch {
    Write-Host ''
    Write-Host ("Error: " + $_.Exception.Message)
    exit 1
} finally {
    if ($puntero -ne [IntPtr]::Zero) {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($puntero)
    }
    Remove-Item Env:\SUPABASE_SERVICE_ROLE_KEY -ErrorAction SilentlyContinue
}
