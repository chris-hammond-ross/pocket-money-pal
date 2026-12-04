# Makes the Android launcher icons in android/{kiosk,parent}/src/main/res/mipmap-*/. Run again if
# the icons change:
#   powershell -NoProfile -File apps/mobile/scripts/android-icons.ps1
#
# ic_launcher_foreground  the adaptive icon's foreground (Android 8+), both apps: the parents' PWA
#                         maskable icon (apps/web/public/parent/icon-maskable-512.png) at 78% of
#                         the 108dp layer (84dp). The launcher masks the layer to its middle
#                         66-72dp, so the pig spans about two-thirds of the tile on its navy and
#                         gold glow, as the installed PWA's icon does (measured on a Samsung
#                         launcher). The icon still covers everything the mask shows; the
#                         background layer (#161525, values/colors.xml) is its edge colour.
# ic_launcher.png         the whole rounded-square icon from the desktop app's
#                         (apps/desktop/build/icon.png), kiosk only. Android 7.1 and older; both
#                         apps' minSdk is 26, so it's never shown.
Add-Type -AssemblyName System.Drawing

$mobile = Split-Path -Parent $PSScriptRoot
$repo = Split-Path -Parent (Split-Path -Parent $mobile)
$maskable = [System.Drawing.Image]::FromFile((Join-Path $repo 'apps\web\public\parent\icon-maskable-512.png'))
$legacy = [System.Drawing.Image]::FromFile((Join-Path $repo 'apps\desktop\build\icon.png'))
$apps = @('kiosk', 'parent')

function Save-Icon([System.Drawing.Image]$source, [string]$path, [int]$canvas, [double]$share) {
  $bitmap = New-Object System.Drawing.Bitmap $canvas, $canvas
  $g = [System.Drawing.Graphics]::FromImage($bitmap)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::Transparent)
  $size = [int][Math]::Round($canvas * $share)
  $offset = [int](($canvas - $size) / 2)
  $g.DrawImage($source, $offset, $offset, $size, $size)
  $g.Dispose()
  New-Item -ItemType Directory -Force (Split-Path -Parent $path) | Out-Null
  $bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bitmap.Dispose()
}

# density → scale from mdpi (48dp legacy icon, 108dp adaptive layer)
$densities = @{ 'mdpi' = 1.0; 'hdpi' = 1.5; 'xhdpi' = 2.0; 'xxhdpi' = 3.0; 'xxxhdpi' = 4.0 }
foreach ($app in $apps) {
  $res = Join-Path $mobile "android\$app\src\main\res"
  foreach ($d in $densities.Keys) {
    $scale = $densities[$d]
    Save-Icon $maskable (Join-Path $res "mipmap-$d\ic_launcher_foreground.png") ([int](108 * $scale)) 0.78
    if ($app -eq 'kiosk') {
      Save-Icon $legacy (Join-Path $res "mipmap-$d\ic_launcher.png") ([int](48 * $scale)) 1.0
    }
  }
  Write-Output "icons -> $res"
}
$maskable.Dispose()
$legacy.Dispose()
