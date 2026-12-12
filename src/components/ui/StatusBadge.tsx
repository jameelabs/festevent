import React from 'react';
import { View, Text, ViewProps } from 'react-native';

interface StatusBadgeProps extends ViewProps {
  status: 'A+' | 'A' | 'B' | 'C' | 'Pending' | 'Completed' | 'Approved' | 'Rejected' | 'Live' | string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, className = '', style, ...props }) => {
  const normalized = String(status).trim().toLowerCase();
  let dotHex = '#8E8E93';
  let bgHex = 'rgba(142, 142, 147, 0.13)';
  let textHex = '#58585D';

  if (normalized === 'a+' || normalized === 'completed' || normalized === 'approved' || normalized === 'done' || normalized === 'live' || normalized === 'published') {
    dotHex = '#0C8B69';
    bgHex = 'rgba(12, 139, 105, 0.12)';
    textHex = '#086B50';
  } else if (normalized === 'a' || normalized === 'scheduled') {
    dotHex = '#007AFF';
    bgHex = 'rgba(0, 122, 255, 0.12)';
    textHex = '#0062CC';
  } else if (normalized === 'b') {
    dotHex = '#0B70B8';
    bgHex = 'rgba(11, 112, 184, 0.12)';
    textHex = '#085790';
  } else if (normalized === 'pending' || normalized === 'working' || normalized === 'postponed') {
    dotHex = '#D98A0C';
    bgHex = 'rgba(242, 167, 35, 0.16)';
    textHex = '#945B00';
  } else if (normalized === 'rejected' || normalized === 'stuck' || normalized === 'urgent') {
    dotHex = '#E85A28';
    bgHex = 'rgba(232, 90, 40, 0.13)';
    textHex = '#B83D12';
  } else if (normalized === 'c') {
    dotHex = '#6E38B8';
    bgHex = 'rgba(110, 56, 184, 0.12)';
    textHex = '#572996';
  }

  return (
    <View
      className={`px-3 py-1 rounded-full self-start flex-row items-center justify-center gap-1.5 ${className}`}
      style={[{ backgroundColor: bgHex, minWidth: 80 }, style]}
      {...props}
    >
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dotHex }} />
      <Text style={{ color: textHex }} className="font-poppins-bold text-[11px] tracking-wide">
        {status}
      </Text>
    </View>
  );
};
