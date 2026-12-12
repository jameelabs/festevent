import React, { createContext, useContext } from 'react';
import { View, ViewProps } from 'react-native';

type SsfCardProps = ViewProps & {
  variant?: 'section' | 'flat';
};

const CardDepthContext = createContext(0);

export const SsfCard: React.FC<SsfCardProps> = ({
  className = '',
  children,
  style,
  variant,
  ...props
}) => {
  const depth = useContext(CardDepthContext);
  const isFlat = variant === 'flat' || (variant !== 'section' && depth > 0);

  return (
    <CardDepthContext.Provider value={depth + 1}>
      <View
        {...(!isFlat ? { dataSet: { coreGlass: 'surface' } } as any : {})}
        className={
          isFlat
            ? `bg-transparent rounded-none border-0 border-b border-ui-border px-0 py-3.5 ${className}`
            : `bg-ui-surface rounded-2xl border border-ui-border p-5 ${className}`
        }
        style={[
          isFlat
            ? { shadowOpacity: 0, elevation: 0 }
            : {
                shadowColor: "#000000",
                shadowOpacity: 0.04,
                shadowRadius: 12,
                shadowOffset: { width: 0, height: 2 },
                elevation: 2,
              },
          style,
        ]}
        {...props}
      >
        {children}
      </View>
    </CardDepthContext.Provider>
  );
};
