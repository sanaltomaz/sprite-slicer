use image::RgbaImage;
use std::collections::HashMap;
use std::path::Path;

/// Result of automatic grid dimension detection for a spritesheet.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectedGrid {
    pub tile_w: u32,
    pub tile_h: u32,
    pub offset_x: u32,
    pub offset_y: u32,
    pub margin_right: u32,
    pub margin_bottom: u32,
    pub spacing_x: u32,
    pub spacing_y: u32,
    pub method: String,
}

#[derive(Debug, Clone, Copy)]
struct AxisResult {
    tile: u32,
    offset: u32,
    margin_end: u32,
    spacing: u32,
    used_alpha_projection: bool,
}

/// Loads an image from disk and infers spritesheet grid parameters.
pub fn detect_grid_file(image_path: &Path) -> Result<DetectedGrid, String> {
    let img = image::open(image_path).map_err(|err| {
        format!(
            "Failed to open spritesheet '{}': {err}",
            image_path.display()
        )
    })?;
    let rgba = img.to_rgba8();
    detect_grid_rgba(&rgba)
}

/// Infers spritesheet grid parameters from an in-memory RGBA8 image.
pub fn detect_grid_rgba(rgba: &RgbaImage) -> Result<DetectedGrid, String> {
    let (img_w, img_h) = rgba.dimensions();
    if img_w == 0 || img_h == 0 {
        return Err("Image dimensions must be greater than zero.".to_string());
    }

    let mut col_occupied = vec![false; img_w as usize];
    let mut row_occupied = vec![false; img_h as usize];
    let mut any_visible = false;

    for (x, y, pixel) in rgba.enumerate_pixels() {
        if pixel[3] > 0 {
            col_occupied[x as usize] = true;
            row_occupied[y as usize] = true;
            any_visible = true;
        }
    }

    if !any_visible {
        return Err("Image is completely transparent; cannot auto-detect grid.".to_string());
    }

    let col_runs = extract_runs(&col_occupied);
    let row_runs = extract_runs(&row_occupied);

    let x_axis = detect_axis(img_w, &col_runs, |a, b| column_diff(rgba, a, b));
    let y_axis = detect_axis(img_h, &row_runs, |a, b| row_diff(rgba, a, b));

    let method = if x_axis.used_alpha_projection || y_axis.used_alpha_projection {
        "alpha-projection".to_string()
    } else {
        "divisor-fallback".to_string()
    };

    Ok(DetectedGrid {
        tile_w: x_axis.tile.max(1),
        tile_h: y_axis.tile.max(1),
        offset_x: x_axis.offset,
        offset_y: y_axis.offset,
        margin_right: x_axis.margin_end,
        margin_bottom: y_axis.margin_end,
        spacing_x: x_axis.spacing,
        spacing_y: y_axis.spacing,
        method,
    })
}

fn extract_runs(occupied: &[bool]) -> Vec<(usize, usize)> {
    let mut runs = Vec::new();
    let mut start: Option<usize> = None;

    for (idx, &is_occ) in occupied.iter().enumerate() {
        match (start, is_occ) {
            (None, true) => start = Some(idx),
            (Some(s), false) => {
                runs.push((s, idx - s));
                start = None;
            }
            _ => {}
        }
    }

    if let Some(s) = start {
        runs.push((s, occupied.len() - s));
    }

    runs
}

fn most_frequent_u32(values: &[u32]) -> u32 {
    let mut counts: HashMap<u32, usize> = HashMap::new();
    for &v in values {
        *counts.entry(v).or_insert(0) += 1;
    }

    counts
        .into_iter()
        .max_by(|(val_a, count_a), (val_b, count_b)| {
            count_a.cmp(count_b).then_with(|| val_b.cmp(val_a))
        })
        .map(|(val, _)| val)
        .unwrap_or(1)
}

fn detect_axis<F>(axis_len: u32, runs: &[(usize, usize)], line_diff: F) -> AxisResult
where
    F: Fn(u32, u32) -> f64,
{
    if axis_len < 8 {
        return AxisResult {
            tile: axis_len,
            offset: 0,
            margin_end: 0,
            spacing: 0,
            used_alpha_projection: false,
        };
    }

    if runs.len() >= 2 {
        let offset = runs[0].0 as u32;
        let last_end = runs
            .last()
            .map(|&(s, len)| (s + len) as u32)
            .unwrap_or(axis_len);
        let margin_end = axis_len.saturating_sub(last_end);

        let strides: Vec<u32> = runs
            .windows(2)
            .map(|w| (w[1].0 - w[0].0) as u32)
            .collect();
        let stride = most_frequent_u32(&strides).max(1);

        let max_run = runs
            .iter()
            .map(|&(_, len)| len as u32)
            .filter(|&len| len <= stride)
            .max()
            .unwrap_or(stride)
            .max(1);

        let (tile, spacing) = if stride > max_run {
            (max_run, stride - max_run)
        } else {
            (stride, 0)
        };

        let clamped_tile = tile
            .min(axis_len.saturating_sub(offset).saturating_sub(margin_end))
            .max(1);
        return AxisResult {
            tile: clamped_tile,
            offset,
            margin_end,
            spacing,
            used_alpha_projection: true,
        };
    }

    // Single contiguous occupied run: either packed tileset or single padded sprite.
    if let Some(&(run_start, run_len)) = runs.first() {
        let run_end = run_start + run_len;
        let has_padding = run_start > 0 || run_end < axis_len as usize;
        if has_padding && run_len > 0 {
            return AxisResult {
                tile: run_len as u32,
                offset: run_start as u32,
                margin_end: axis_len.saturating_sub(run_end as u32),
                spacing: 0,
                used_alpha_projection: true,
            };
        }
    }

    let tile = detect_divisor_fallback(axis_len, line_diff);
    AxisResult {
        tile,
        offset: 0,
        margin_end: 0,
        spacing: 0,
        used_alpha_projection: false,
    }
}

fn detect_divisor_fallback<F>(axis_len: u32, line_diff: F) -> u32
where
    F: Fn(u32, u32) -> f64,
{
    const STANDARD_SIZES: [u32; 8] = [64, 48, 32, 24, 16, 128, 96, 8];

    let mut candidates: Vec<u32> = STANDARD_SIZES
        .iter()
        .copied()
        .filter(|&s| s >= 8 && s <= axis_len / 2 && axis_len.is_multiple_of(s))
        .collect();

    if candidates.is_empty() {
        for s in 8..=(axis_len / 2) {
            if axis_len.is_multiple_of(s) {
                candidates.push(s);
            }
        }
    }

    if candidates.is_empty() {
        return axis_len;
    }

    // Precompute adjacent line diffs once in O(pixels) total.
    let adjacent_diffs: Vec<f64> = (0..(axis_len - 1)).map(|i| line_diff(i, i + 1)).collect();
    let global_avg = if adjacent_diffs.is_empty() {
        0.0
    } else {
        adjacent_diffs.iter().sum::<f64>() / adjacent_diffs.len() as f64
    };

    let mut best_size = candidates[0];
    let mut best_score = f64::NEG_INFINITY;

    for &size in &candidates {
        let count = axis_len / size;
        if count < 2 {
            continue;
        }

        let mut boundary_sum = 0.0;
        for k in 1..count {
            let boundary_idx = (k * size - 1) as usize;
            boundary_sum += adjacent_diffs[boundary_idx];
        }
        let boundary_avg = boundary_sum / (count - 1) as f64;

        let std_bonus = if STANDARD_SIZES.contains(&size) {
            0.05
        } else {
            0.0
        };
        let ratio = if global_avg > 1e-6 {
            boundary_avg / global_avg
        } else {
            1.0
        };
        let score = ratio + std_bonus;

        if score > best_score {
            best_score = score;
            best_size = size;
        }
    }

    best_size
}

fn pixel_distance(a: &[u8; 4], b: &[u8; 4]) -> f64 {
    let dr = (a[0] as i32 - b[0] as i32).abs();
    let dg = (a[1] as i32 - b[1] as i32).abs();
    let db = (a[2] as i32 - b[2] as i32).abs();
    let da = (a[3] as i32 - b[3] as i32).abs();
    (dr + dg + db + da) as f64
}

fn column_diff(rgba: &RgbaImage, x1: u32, x2: u32) -> f64 {
    let h = rgba.height();
    if h == 0 {
        return 0.0;
    }
    let mut sum = 0.0;
    for y in 0..h {
        sum += pixel_distance(&rgba.get_pixel(x1, y).0, &rgba.get_pixel(x2, y).0);
    }
    sum / h as f64
}

fn row_diff(rgba: &RgbaImage, y1: u32, y2: u32) -> f64 {
    let w = rgba.width();
    if w == 0 {
        return 0.0;
    }
    let mut sum = 0.0;
    for x in 0..w {
        sum += pixel_distance(&rgba.get_pixel(x, y1).0, &rgba.get_pixel(x, y2).0);
    }
    sum / w as f64
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgba;

    fn fill_rect(
        img: &mut RgbaImage,
        x0: u32,
        y0: u32,
        w: u32,
        h: u32,
        color: Rgba<u8>,
    ) {
        for y in y0..(y0 + h) {
            for x in x0..(x0 + w) {
                img.put_pixel(x, y, color);
            }
        }
    }

    #[test]
    fn test_alpha_projection_with_offset_and_spacing() {
        // 4 cols x 2 rows of 32x32 tiles with offset=(4, 8) and spacing=(2, 4)
        // Width = 4 + 4*32 + 3*2 = 138, Height = 8 + 2*32 + 1*4 = 76
        let mut img = RgbaImage::new(138, 76);
        for row in 0..2 {
            for col in 0..4 {
                let x = 4 + col * (32 + 2);
                let y = 8 + row * (32 + 4);
                fill_rect(&mut img, x, y, 32, 32, Rgba([200, 100, 50, 255]));
            }
        }

        let detected = detect_grid_rgba(&img).expect("detection should succeed");
        assert_eq!(detected.tile_w, 32);
        assert_eq!(detected.tile_h, 32);
        assert_eq!(detected.offset_x, 4);
        assert_eq!(detected.offset_y, 8);
        assert_eq!(detected.spacing_x, 2);
        assert_eq!(detected.spacing_y, 4);
        assert_eq!(detected.method, "alpha-projection");
    }

    #[test]
    fn test_packed_tileset_divisor_fallback() {
        // 128x64 packed sheet of 32x32 solid-colored distinct tiles (no transparent gutters)
        let mut img = RgbaImage::new(128, 64);
        let colors = [
            Rgba([255, 0, 0, 255]),
            Rgba([0, 255, 0, 255]),
            Rgba([0, 0, 255, 255]),
            Rgba([255, 255, 0, 255]),
            Rgba([255, 0, 255, 255]),
            Rgba([0, 255, 255, 255]),
            Rgba([128, 64, 32, 255]),
            Rgba([32, 128, 200, 255]),
        ];

        for row in 0..2 {
            for col in 0..4 {
                let color = colors[(row * 4 + col) as usize];
                fill_rect(&mut img, col * 32, row * 32, 32, 32, color);
            }
        }

        let detected = detect_grid_rgba(&img).expect("detection should succeed");
        assert_eq!(detected.tile_w, 32);
        assert_eq!(detected.tile_h, 32);
        assert_eq!(detected.offset_x, 0);
        assert_eq!(detected.offset_y, 0);
        assert_eq!(detected.spacing_x, 0);
        assert_eq!(detected.spacing_y, 0);
        assert_eq!(detected.method, "divisor-fallback");
    }

    #[test]
    fn test_single_padded_sprite() {
        let mut img = RgbaImage::new(64, 64);
        fill_rect(&mut img, 10, 12, 24, 28, Rgba([10, 200, 120, 255]));

        let detected = detect_grid_rgba(&img).expect("detection should succeed");
        assert_eq!(detected.tile_w, 24);
        assert_eq!(detected.tile_h, 28);
        assert_eq!(detected.offset_x, 10);
        assert_eq!(detected.offset_y, 12);
        assert_eq!(detected.margin_right, 30);
        assert_eq!(detected.margin_bottom, 24);
        assert_eq!(detected.spacing_x, 0);
        assert_eq!(detected.spacing_y, 0);
        assert_eq!(detected.method, "alpha-projection");
    }

    #[test]
    fn test_alpha_projection_with_all_four_margins() {
        // 2x2 grid of 16x16 tiles, offset=(4, 6), spacing=(2, 4), margin_right=8, margin_bottom=10
        // Width = 4 + 16 + 2 + 16 + 8 = 46, Height = 6 + 16 + 4 + 16 + 10 = 52
        let mut img = RgbaImage::new(46, 52);
        for row in 0..2 {
            for col in 0..2 {
                let x = 4 + col * 18;
                let y = 6 + row * 20;
                fill_rect(&mut img, x, y, 16, 16, Rgba([220, 180, 90, 255]));
            }
        }

        let detected = detect_grid_rgba(&img).expect("detection should succeed");
        assert_eq!(detected.tile_w, 16);
        assert_eq!(detected.tile_h, 16);
        assert_eq!(detected.offset_x, 4);
        assert_eq!(detected.offset_y, 6);
        assert_eq!(detected.margin_right, 8);
        assert_eq!(detected.margin_bottom, 10);
        assert_eq!(detected.spacing_x, 2);
        assert_eq!(detected.spacing_y, 4);
    }

    #[test]
    fn test_fully_transparent_image_returns_error() {
        let img = RgbaImage::new(64, 64);
        let err = detect_grid_rgba(&img).expect_err("transparent image must fail");
        assert!(err.contains("completely transparent"));
    }
}
