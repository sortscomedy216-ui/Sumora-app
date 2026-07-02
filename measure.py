from PIL import Image

img = Image.open('public/logo.png').convert('RGB')
w, h = img.size

center_bbox = [w, h, 0, 0]
red_bbox = [w, h, 0, 0]

for y in range(h):
    for x in range(w):
        r, g, b = img.getpixel((x, y))
        is_black = r < 20 and g < 20 and b < 20
        is_red = r > 150 and g < 50 and b < 50
        
        if not is_black:
            red_bbox[0] = min(red_bbox[0], x)
            red_bbox[1] = min(red_bbox[1], y)
            red_bbox[2] = max(red_bbox[2], x)
            red_bbox[3] = max(red_bbox[3], y)
            
            if not is_red:
                center_bbox[0] = min(center_bbox[0], x)
                center_bbox[1] = min(center_bbox[1], y)
                center_bbox[2] = max(center_bbox[2], x)
                center_bbox[3] = max(center_bbox[3], y)

print(f"Image size: {w}x{h}")
print(f"Red square bbox: {red_bbox}")
print(f"Center circles bbox: {center_bbox}")
