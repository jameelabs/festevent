import React from 'react';
import { View, Text, Platform } from 'react-native';
import { useCoreAppearance } from '@/core/contexts/CoreAppearanceContext';
import { coreColor } from '@/constants/coreTheme';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  leftComponent?: React.ReactNode;
  rightComponent?: React.ReactNode;
}

export function PageHeader({ title, subtitle, leftComponent, rightComponent }: PageHeaderProps) {
  const appearance = useCoreAppearance();
  const isDark = appearance?.isDark ?? false;

  return (
    <View
      {...(Platform.OS === 'web' ? ({ dataSet: { coreGlass: 'navigation' } } as any) : {})}
      className="px-6 py-4 z-10 flex-row items-center border-b border-ui-border"
      style={Platform.select({
        web: {
          minHeight: 72,
          position: 'sticky' as any,
          top: 0,
          backgroundColor: isDark ? 'rgba(28, 28, 30, 0.80)' : 'rgba(255, 255, 255, 0.78)',
          backdropFilter: 'blur(22px) saturate(180%)',
          WebkitBackdropFilter: 'blur(22px) saturate(180%)',
          boxShadow: isDark
            ? '0 1px 0 rgba(255, 255, 255, 0.08)'
            : '0 2px 12px rgba(0, 0, 0, 0.03)',
        } as any,
        default: {
          minHeight: 68,
          backgroundColor: coreColor('#FFFFFF', 'surface'),
        },
      })}
    >
      {leftComponent && <View className="mr-3">{leftComponent}</View>}
      <View className="flex-1 justify-center">
        {Platform.OS === 'web' ? (
          <h1
            style={{
              margin: 0,
              fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Plus Jakarta Sans", sans-serif',
              fontSize: 24,
              fontWeight: 700,
              letterSpacing: '-0.028em',
              color: isDark ? '#F5F5F7' : '#1D1D1F',
              lineHeight: '30px',
            }}
          >
            {title}
          </h1>
        ) : (
          <Text accessibilityRole="header" className="text-xl font-poppins-bold text-ui-text tracking-tight">
            {title}
          </Text>
        )}
        {subtitle && <Text className="text-xs font-poppins text-ui-text-muted mt-0.5">{subtitle}</Text>}
      </View>
      {rightComponent && <View className="ml-3">{rightComponent}</View>}
    </View>
  );
}
