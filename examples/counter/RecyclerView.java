package android.support.v7.widget;

import android.app.Activity;
import android.widget.FrameLayout;

/** Measuring a guest view must preserve its animator when an animation clock exists. */
public class RecyclerView extends FrameLayout {
    public static class ItemAnimator {}
    private ItemAnimator animator = new ItemAnimator();
    public int clears;
    public RecyclerView(Activity context) { super(context); }
    public void setItemAnimator(ItemAnimator value) {
        animator = value;
        clears++;
        System.gc();
    }
    @Override protected void onMeasure(int width, int height) {
        if (animator == null) throw new IllegalStateException("host discarded the guest animator");
        System.gc();
        super.onMeasure(width, height);
    }
}
