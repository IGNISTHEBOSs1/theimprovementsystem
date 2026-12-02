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

/**
 * Renders Kinetic's signature ±10% Buffer Cone trajectory chart into an ARGB_8888 Bitmap
 * for native RemoteViews home screen widgets.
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
        int safeW = Math.max(420, widthPx);
        int safeH = Math.max(130, heightPx);

        Bitmap bitmap = Bitmap.createBitmap(safeW, safeH, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        boolean dark = WidgetStorage.isDarkMode(context);

        // Adaptive card surface inside the graph frame
        int bgFill = dark ? Color.parseColor("#0F1623") : Color.parseColor("#FFFFFF");
        int borderStroke = dark ? Color.parseColor("#23304A") : Color.parseColor("#E5E0D5");
        int guideColor = dark ? Color.parseColor("#334155") : Color.parseColor("#CBD5E1");
        int labelColor = dark ? Color.parseColor("#94A3B8") : Color.parseColor("#64748B");

        int emerald = dark ? Color.parseColor("#34D399") : Color.parseColor("#059669");
        int accent = isBufferWarning
                ? (dark ? Color.parseColor("#FBBF24") : Color.parseColor("#B45309"))
                : emerald;

        float radius = 24f;
        RectF bounds = new RectF(1f, 1f, safeW - 1f, safeH - 1f);

        Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        bgPaint.setStyle(Paint.Style.FILL);
        bgPaint.setColor(bgFill);
        canvas.drawRoundRect(bounds, radius, radius, bgPaint);

        Paint borderPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        borderPaint.setStyle(Paint.Style.STROKE);
        borderPaint.setStrokeWidth(2f);
        borderPaint.setColor(borderStroke);
        canvas.drawRoundRect(bounds, radius, radius, borderPaint);

        float padLeft = 26f;
        float padRight = 26f;
        float padTop = 20f;
        float padBottom = 26f;

        float x0 = padLeft;
        float xEnd = safeW - padRight;
        float yBase = safeH - padBottom;
        float yTargetEnd = padTop + 14f;

        // Subtle horizontal baseline
        Paint basePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        basePaint.setColor(guideColor);
        basePaint.setAlpha(dark ? 95 : 130);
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
                dark ? Color.argb(14, 16, 185, 129) : Color.argb(18, 5, 150, 105),
                dark ? Color.argb(68, 52, 211, 153) : Color.argb(54, 5, 150, 105),
                Shader.TileMode.CLAMP
        ));
        canvas.drawPath(conePath, conePaint);

        // Nominal Target Dashed Trajectory Line
        Paint nominalPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        nominalPaint.setStyle(Paint.Style.STROKE);
        nominalPaint.setColor(labelColor);
        nominalPaint.setAlpha(dark ? 155 : 170);
        nominalPaint.setStrokeWidth(2.6f);
        nominalPaint.setPathEffect(new DashPathEffect(new float[]{10f, 8f}, 0f));
        canvas.drawLine(x0, yBase, xEnd, yTargetEnd, nominalPaint);

        // Actual User Trajectory Progress Line up to elapsed progress
        int safeHorizon = Math.max(1, horizonDays);
        float elapsedFrac = Math.max(0.06f, Math.min(1.0f, (float) Math.max(1, elapsedDays) / (float) safeHorizon));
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

        // Outer subtle glow halo around active progress point
        Paint haloPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        haloPaint.setStyle(Paint.Style.FILL);
        haloPaint.setColor(accent);
        haloPaint.setAlpha(60);
        canvas.drawCircle(xCur, yCur, 13f, haloPaint);

        // Crisp active dot
        Paint dotPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        dotPaint.setStyle(Paint.Style.FILL);
        dotPaint.setColor(accent);
        canvas.drawCircle(xCur, yCur, 6.5f, dotPaint);

        // Corner micro-labels
        Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        textPaint.setColor(labelColor);
        textPaint.setTextSize(19f);
        textPaint.setTextAlign(Paint.Align.LEFT);
        canvas.drawText("D1", x0, safeH - 7f, textPaint);

        textPaint.setTextAlign(Paint.Align.RIGHT);
        canvas.drawText("D" + safeHorizon, xEnd, safeH - 7f, textPaint);

        return bitmap;
    }
}
