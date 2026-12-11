import React from 'react';
import { Text, View } from 'react-native';
import { FesteventLogo } from './FesteventLogo';

interface SsfLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
}

export const SsfLogo: React.FC<SsfLogoProps> = ({ size = 'md', showText = true }) => {
  const sizes = { sm: 28, md: 40, lg: 56, xl: 72 };

  return (
    <View className="flex-row items-center justify-center">
      <FesteventLogo size={sizes[size]} />
      {showText && (
        <View className="ml-3 justify-center">
          <Text className="text-ui-text font-poppins-bold text-sm tracking-tight leading-tight">
            Festevent
          </Text>
          <Text className="text-ui-primary font-poppins-bold text-[10px] uppercase tracking-widest leading-none mt-0.5">
            Work OS
          </Text>
        </View>
      )}
    </View>
  );
};
