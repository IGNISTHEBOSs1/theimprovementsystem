package com.kinetic.app.widgets;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;

/**
 * Renders Kinetic's ±10% Buffer Cone trajectory chart into a crisp ARGB_8888 Bitmap
 * styled with Woodsmoke (#0e0f10 dark / #fafafa light) and Neon Emerald (#34D399).
 */
public final class WidgetConeRenderer {

    private WidgetConeRenderer() {}

    public static Bitmap render(
            Context context,
            int widthPx,
            int heightPx,
            int elapsedDays,
            int horizonDays,
            double paceRatio,
            boolean isBufferWarning
    ) {
        int safeW = Math.max(460, widthPx);
        int safeH = Math.max(150, heightPx);

        Bitmap bitmap = Bitmap.createBitmap(safeW, safeH, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        boolean dark = WidgetStorage.isDarkMode(context);

        int bgFill = dark ? Color.parseColor("#181A1B") : Color.parseColor("#FFFFFF");
        int borderStroke = dark ? Color.parseColor("#404245") : Color.parseColor("#E5E6E7");
        int guideColor = dark ? Color.parseColor("#404245") : Color.parseColor("#D5D6D7");
        int labelColor = dark ? Color.parseColor("#A3A5A8") : Color.parseColor("#54575A");

        int accentEmerald = dark ? Color.parseColor("#34D399") : Color.parseColor("#059669");
        int accent = isBufferWarning
                ? (dark ? Color.parseColor("#A3A5A8") : Color.parseColor("#54575A"))
                : accentEmerald;

        float radius = 26f;
        RectF bounds = new RectF(1.5f, 1.5f, safeW - 1.5f, safeH - 1.5f);

        Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        bgPaint.setStyle(Paint.Style.FILL);
        bgPaint.setColor(bgFill);
        canvas.drawRoundRect(bounds, radius, radius, bgPaint);

        Paint borderPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        borderPaint.setStyle(Paint.Style.STROKE);
        borderPaint.setStrokeWidth(2f);
        borderPaint.setColor(borderStroke);
        canvas.drawRoundRect(bounds, radius, radius, borderPaint);

        float padLeft = 28f;
        float padRight = 28f;
        float padTop = 22f;
        float padBottom = 32f;

        float x0 = padLeft;
        float xEnd = safeW - padRight;
        float yBase = safeH - padBottom;
        float yTargetEnd = padTop + 10f;

        // Subtle mid & top reference guide hairlines
        Paint midGuidePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        midGuidePaint.setColor(guideColor);
        midGuidePaint.setAlpha(dark ? 55 : 75);
        midGuidePaint.setStrokeWidth(1.5f);
        midGuidePaint.setPathEffect(new DashPathEffect(new float[]{6f, 8f}, 0f));
        float yMid = (yBase + yTargetEnd) * 0.5f;
        canvas.drawLine(x0, yMid, xEnd, yMid, midGuidePaint);

        // Baseline rule
        Paint basePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        basePaint.setColor(guideColor);
        basePaint.setAlpha(dark ? 110 : 140);
        basePaint.setStrokeWidth(2f);
        canvas.drawLine(x0, yBase, xEnd, yBase, basePaint);

        // ±10% Mathematical Buffer Cone Polygon Fan
        float coneSpreadHalf = (yBase - yTargetEnd) * 0.14f;
        float yUpperEnd = Math.max(padTop, yTargetEnd - coneSpreadHalf);
        float yLowerEnd = Math.min(yBase - 6f, yTargetEnd + coneSpreadHalf);

        Path conePath = new Path();
        conePath.moveTo(x0, yBase);
        conePath.lineTo(xEnd, yUpperEnd);
        conePath.lineTo(xEnd, yLowerEnd);
        conePath.close();

        Paint conePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        conePaint.setStyle(Paint.Style.FILL);
        conePaint.setShader(new LinearGradient(
                x0, yBase, xEnd, yTargetEnd,
                dark ? Color.argb(14, 52, 211, 153) : Color.argb(14, 5, 150, 105),
                dark ? Color.argb(64, 52, 211, 153) : Color.argb(48, 5, 150, 105),
                Shader.TileMode.CLAMP
        ));
        canvas.drawPath(conePath, conePaint);

        // Nominal Target Dashed Trajectory Line
        Paint nominalPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        nominalPaint.setStyle(Paint.Style.STROKE);
        nominalPaint.setColor(labelColor);
        nominalPaint.setAlpha(dark ? 150 : 170);
        nominalPaint.setStrokeWidth(2.4f);
        nominalPaint.setPathEffect(new DashPathEffect(new float[]{10f, 8f}, 0f));
        canvas.drawLine(x0, yBase, xEnd, yTargetEnd, nominalPaint);

        // Actual User Trajectory Progress Curve up to current day
        int safeHorizon = Math.max(1, horizonDays);
        int safeElapsed = Math.max(1, Math.min(safeHorizon, elapsedDays));
        float elapsedFrac = Math.max(0.06f, Math.min(1.0f, (float) safeElapsed / (float) safeHorizon));
        float clampedPace = (float) Math.max(0.55, Math.min(1.18, paceRatio > 0 ? paceRatio : 1.0));

        float xCur = x0 + (xEnd - x0) * elapsedFrac;
        float nominalYAtCur = yBase - (yBase - yTargetEnd) * elapsedFrac;
        float nominalHeightAtCur = yBase - nominalYAtCur;
        float yCur = Math.max(padTop, Math.min(yBase - 4f, yBase - nominalHeightAtCur * clampedPace));

        Path actualPath = new Path();
        actualPath.moveTo(x0, yBase);
        float ctrlX = x0 + (xCur - x0) * 0.55f;
        float ctrlY = yBase - (yBase - yCur) * 0.42f;
        actualPath.quadTo(ctrlX, ctrlY, xCur, yCur);

        Paint linePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        linePaint.setStyle(Paint.Style.STROKE);
        linePaint.setStrokeWidth(5f);
        linePaint.setStrokeCap(Paint.Cap.ROUND);
        linePaint.setColor(accent);
        canvas.drawPath(actualPath, linePaint);

        Paint haloPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        haloPaint.setStyle(Paint.Style.FILL);
        haloPaint.setColor(accent);
        haloPaint.setAlpha(56);
        canvas.drawCircle(xCur, yCur, 13f, haloPaint);

        Paint dotPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        dotPaint.setStyle(Paint.Style.FILL);
        dotPaint.setColor(accent);
        canvas.drawCircle(xCur, yCur, 6.5f, dotPaint);

        // Axis labels
        Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        textPaint.setTypeface(Typeface.MONOSPACE);
        textPaint.setColor(labelColor);
        textPaint.setTextSize(20f);

        textPaint.setTextAlign(Paint.Align.LEFT);
        canvas.drawText("D1", x0, safeH - 9f, textPaint);

        if (elapsedFrac > 0.22f && elapsedFrac < 0.78f) {
            textPaint.setColor(accent);
            textPaint.setTextAlign(Paint.Align.CENTER);
            canvas.drawText("D" + safeElapsed, xCur, safeH - 9f, textPaint);
            textPaint.setColor(labelColor);
        }

        textPaint.setTextAlign(Paint.Align.RIGHT);
        canvas.drawText("D" + safeHorizon, xEnd, safeH - 9f, textPaint);

        return bitmap;
    }
}
