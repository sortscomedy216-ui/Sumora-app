from PIL import Image

# Read logo
img = Image.open('public/logo.png').convert('RGBA')
w, h = img.size

# Background is just solid red #EF0517
bg = Image.new('RGBA', (w, h), (239, 5, 23, 255))
bg.save('assets/icon-background.png')

# Foreground should be transparent outside of the red rounded rectangle, 
# but adaptive icons crop it into a circle/squircle anyway.
# Actually, the user wants the logo to fill the app icon.
# The logo has a red background and inner circles.
# If we just use the logo itself as both or as a single `icon.png`, 
# wait! The user provided a logo that is a rounded square. 
# Android standard icons are adaptive. 
# Let's just make icon-background.png solid red, 
# and icon-foreground.png the inner circle stuff with transparent background.

center_c = (w//2, h//2)
r = int(w * 0.4) # radius of the outer purple circle is about 38%

fg = Image.new('RGBA', (w, h), (0, 0, 0, 0))

# We can just copy the pixels from the original image for the foreground,
# but we need to mask out the red background so it is transparent.
# It's easier: just paste the original image into foreground? 
# Wait, if we provide ONLY the original image as icon-foreground.png, 
# and make it scaled up slightly, it might fill the adaptive icon perfectly.

