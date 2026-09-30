import io
import sys

import numpy as np
from PIL import Image
from rembg import new_session, remove
from scipy.ndimage import label


def select_component(image: Image.Image, point_x: float, point_y: float) -> Image.Image:
    if point_x < 0 or point_y < 0:
        return image

    rgba = np.array(image.convert("RGBA"))
    alpha = rgba[:, :, 3]
    binary = alpha > 18
    labels, count = label(binary)
    if count == 0:
        return image

    height, width = alpha.shape
    px = int(np.clip(point_x, 0, 1) * (width - 1))
    py = int(np.clip(point_y, 0, 1) * (height - 1))
    selected = int(labels[py, px])

    if selected == 0:
        coords = np.argwhere(binary)
        if coords.size == 0:
            return image
        distances = (coords[:, 0] - py) ** 2 + (coords[:, 1] - px) ** 2
        nearest_y, nearest_x = coords[int(np.argmin(distances))]
        selected = int(labels[nearest_y, nearest_x])

    component = labels == selected
    if int(component.sum()) < max(64, int(width * height * 0.001)):
        return image

    rgba[:, :, 3] = np.where(component, alpha, 0).astype(np.uint8)
    return Image.fromarray(rgba, "RGBA")


def main() -> None:
    if len(sys.argv) < 6:
        raise SystemExit("usage: segment.py input output model_dir point_x point_y")

    input_path, output_path = sys.argv[1], sys.argv[2]
    point_x, point_y = float(sys.argv[4]), float(sys.argv[5])

    with open(input_path, "rb") as source:
        result_bytes = remove(source.read(), session=new_session("silueta"))

    result = Image.open(io.BytesIO(result_bytes)).convert("RGBA")
    result = select_component(result, point_x, point_y)
    result.save(output_path, "PNG", optimize=True)


if __name__ == "__main__":
    main()
