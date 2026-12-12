; names.asm: addresses the project uses (provided, read-only)
BORDER  = $d020         ; border colour
RASTER  = $d012         ; raster line, low 8 bits
JOY2    = $dc00         ; joystick 2: a bit is 0 while held
ROW     = $07c0         ; screen memory of row 24
pos     = $fb           ; column of the paddle's left end
