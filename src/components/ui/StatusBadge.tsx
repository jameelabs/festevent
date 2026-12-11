import React from 'react';
import { View, Text, ViewProps } from 'react-native';

interface StatusBadgeProps extends ViewProps {
  status: 'A+' | 'A' | 'B' | 'C' | 'Pending' | 'Completed' | 'Approved' | 'Rejected' | 'Live' | string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, className = '', style, ...props }) => {
  const normalized = String(status).trim().toLowerCase();
  let bgHex = '#676879';

  if (normalized === 'a+' || normalized === 'completed' || normalized === 'approved' || normalized === 'done' || normalized === 'live' || normalized === 'published') {
    bgHex = '#00C875';
  } else if (normalized === 'a' || normalized === 'scheduled') {
    bgHex = '#0073EA';
  } else if (normalized === 'b') {
    bgHex = '#579BFC';
  } else if (normalized === 'pending' || normalized === 'working' || normalized === 'postponed') {
    bgHex = '#FDAB3D';
  } else if (normalized === 'rejected' || normalized === 'stuck' || normalized === 'urgent') {
    bgHex = '#E2445C';
  } else if (normalized === 'c') {
    bgHex = '#A25DDC';
  }

  return (
    <View
      className={`px-3 py-1 rounded self-start items-center justify-center ${className}`}
      style={[{ backgroundColor: bgHex, minWidth: 84 }, style]}
      {...props}
    >
      <Text className="font-poppins-bold text-[11px] uppercase tracking-wider text-white">
        {status}
      </Text>
    </View>
  );
};
