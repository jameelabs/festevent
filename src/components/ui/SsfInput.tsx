import React, { useState } from 'react';
import { Platform, View, Text, TextInput, TextInputProps, TouchableOpacity } from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { ui } from '@/constants/designSystem';

interface SsfInputProps extends TextInputProps {
  label?: string;
  error?: string;
  showToggle?: boolean; // enable show/hide for password fields
}

export const SsfInput: React.FC<SsfInputProps> = ({
  label,
  error,
  className = '',
  showToggle = false,
  secureTextEntry,
  onFocus,
  onBlur,
  style,
  ...props
}) => {
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);

  return (
    <View className={`mb-4 ${className}`}>
      {label && (
        <Text className="text-ui-text font-poppins-bold text-xs mb-1.5 tracking-tight">
          {label}
        </Text>
      )}
      <View
        style={[
          {
            position: 'relative',
            flexDirection: 'row',
            alignItems: 'center',
            borderRadius: 12,
            borderWidth: 1,
            borderColor: error
              ? ui.colors.danger
              : focused
                ? ui.colors.primary
                : ui.colors.borderStrong,
            backgroundColor: ui.colors.surface,
          },
          Platform.OS === 'web' && focused && !error
            ? ({ boxShadow: '0 0 0 4px rgba(0, 122, 255, 0.16)', transition: 'border-color 0.16s ease, box-shadow 0.16s ease' } as any)
            : undefined,
        ]}
      >
        <TextInput
          className="flex-1 px-3.5 text-ui-text font-poppins"
          style={[
            {
              paddingRight: showToggle ? 46 : 14,
              minHeight: 46,
              fontSize: 14,
              ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
            },
            style,
          ]}
          placeholderTextColor={ui.colors.textSubtle}
          secureTextEntry={showToggle ? !visible : secureTextEntry}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...props}
        />
        {showToggle && (
          <TouchableOpacity
            onPress={() => setVisible((v) => !v)}
            style={{
              position: 'absolute',
              right: 12,
              padding: 4,
            }}
          >
            {visible ? (
              <EyeOff size={18} color={ui.colors.textMuted} />
            ) : (
              <Eye size={18} color={ui.colors.textMuted} />
            )}
          </TouchableOpacity>
        )}
      </View>
      {error && (
        <Text className="text-core-danger-red-600 font-poppins text-xs mt-1.5">{error}</Text>
      )}
    </View>
  );
};
