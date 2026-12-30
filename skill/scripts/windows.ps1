# Windows native raster backend. Receives only drawing primitives over standard input.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$reader = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), [Text.Encoding]::UTF8)
$page = ConvertFrom-Json -InputObject ($reader.ReadToEnd())
$scale = 1.5
$bmp = New-Object System.Drawing.Bitmap([int]($page.w*$scale), [int]($page.h*$scale))
$g = [Drawing.Graphics]::FromImage($bmp)
$g.ScaleTransform($scale,$scale)
$g.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [Drawing.Text.TextRenderingHint]::AntiAliasGridFit
if ($page.sky) {
    $streamIn = [IO.MemoryStream]::new([Convert]::FromBase64String($page.sky))
    $cover = [Drawing.Image]::FromStream($streamIn)
    $g.DrawImage($cover,0,0,1200,736)
    $cover.Dispose()
    $streamIn.Dispose()
}
$fmt = [Drawing.StringFormat]::GenericTypographic.Clone()
$fmt.LineAlignment = [Drawing.StringAlignment]::Center
$fonts = @{}
$brushes = @{}
$installed = (New-Object Drawing.Text.InstalledFontCollection).Families.Name
$family = @('Microsoft YaHei UI','Microsoft YaHei','微软雅黑','Microsoft JhengHei','SimHei','SimSun','宋体','Noto Sans CJK SC') | Where-Object { $installed -contains $_ } | Select-Object -First 1
if (-not $family) { throw 'CJK_FONT_MISSING' }
foreach ($a in $page.ops) {
    $col = [string]$a[1]
    if (-not $brushes.ContainsKey($col)) {
        $brushes[$col] = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($col))
    }
    $brush = $brushes[$col]
    $x = [single]$a[2]
    $y = [single]$a[3]
    switch ($a[0]) {
        'rect' { $g.FillRectangle($brush,$x,$y,[single]$a[4],[single]$a[5]) }
        'oval' { $g.FillEllipse($brush,$x,$y,[single]$a[4],[single]$a[5]) }
        'line' {
            $pen = [Drawing.Pen]::new($brush,[single]$a[6])
            $g.DrawLine($pen,$x,$y,[single]$a[4],[single]$a[5])
            $pen.Dispose()
        }
        'poly' {
            $points = for($j=2;$j -lt $a.Length;$j+=2){[Drawing.PointF]::new([single]$a[$j],[single]$a[$j+1])}
            $g.FillPolygon($brush,[Drawing.PointF[]]$points)
        }
        'text' {
            $key = "$($a[4])-$($a[5])-$($a[8])"
            if (-not $fonts.ContainsKey($key)) {
                $style = if ($a[5]) { [Drawing.FontStyle]::Bold } else { [Drawing.FontStyle]::Regular }
                $ff = if($a[8]){'Arial'}else{$family}
                $fonts[$key]=[Drawing.Font]::new($ff,[single]$a[4],$style,[Drawing.GraphicsUnit]::Pixel)
            }
            $fmt.Alignment = [Drawing.StringAlignment]([int]$a[6])
            $g.DrawString([string]$a[7],$fonts[$key],$brush,[Drawing.PointF]::new($x,$y),$fmt)
        }
    }
}
$stream = New-Object IO.MemoryStream
$bmp.Save($stream,[Drawing.Imaging.ImageFormat]::Png)
$stream.Position=0
$stream.CopyTo([Console]::OpenStandardOutput())
$stream.Dispose()
$g.Dispose()
$bmp.Dispose()
foreach ($item in $fonts.Values) { $item.Dispose() }
foreach ($item in $brushes.Values) { $item.Dispose() }
