package org.droidless.grids;

import android.app.ExpandableListActivity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseExpandableListAdapter;
import android.widget.ExpandableListView;
import android.widget.TextView;

/** Separate group and child indexes with a row identifier wider than an int. */
public final class Groups extends ExpandableListActivity {
    private int changes;
    public void show() { setListAdapter(new Items()); }
    @Override public void onGroupExpand(int group) { changes += group + 1; }
    @Override public void onGroupCollapse(int group) { changes -= group + 1; }
    @Override public boolean onChildClick(ExpandableListView list, View row, int group, int child, long id) {
        if (group != 1 || child != 0 || !list.isGroupExpanded(group) || changes != 2)
            throw new IllegalStateException("wrong group");
        ((TextView)row).setText("Selected " + id);
        return true;
    }
    private final class Items extends BaseExpandableListAdapter {
        public int getGroupCount() { return 2; }
        public int getChildrenCount(int group) { return 2; }
        public Object getGroup(int group) { return "Group " + group; }
        public Object getChild(int group, int child) { return group + "." + child; }
        public long getGroupId(int group) { return group; }
        public long getChildId(int group, int child) { return 5000000000L + 10L*group + child; }
        public boolean hasStableIds() { return true; }
        public boolean isChildSelectable(int group, int child) { return child == 0; }
        public View getGroupView(int group, boolean open, View reuse, ViewGroup parent) {
            TextView v = new TextView(Groups.this);
            v.setText(getGroup(group) + (open ? " open" : " closed"));
            return v;
        }
        public View getChildView(int group, int child, boolean last, View reuse, ViewGroup parent) {
            TextView v = new TextView(Groups.this);
            v.setText(getChild(group, child) + (last ? " last" : ""));
            return v;
        }
    }
}
