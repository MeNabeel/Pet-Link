import React from 'react';
import {
  View,
  Text as RNText,
  TouchableOpacity,
  TextInput,
  Switch as RNSwitch,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useUITheme } from './ThemeContext';

export { UIThemeProvider, useUITheme, LIGHT_TOKENS, DARK_TOKENS } from './ThemeContext';

const SPACE_MAP = {
  none: 0,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
};

const RADIUS_MAP = {
  none: 0,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  full: 9999,
};

const resolveSpace = (v) => (typeof v === 'number' ? v : (SPACE_MAP[v] ?? undefined));
const resolveRadius = (v) => (typeof v === 'number' ? v : (RADIUS_MAP[v] ?? undefined));

/** gluestack-style Box primitive */
export function Box({
  children,
  p,
  px,
  py,
  m,
  mx,
  my,
  bg,
  rounded,
  border,
  flex,
  style,
  ...rest
}) {
  const { tokens } = useUITheme();
  return (
    <View
      style={[
        {
          padding: resolveSpace(p),
          paddingHorizontal: resolveSpace(px),
          paddingVertical: resolveSpace(py),
          margin: resolveSpace(m),
          marginHorizontal: resolveSpace(mx),
          marginVertical: resolveSpace(my),
          backgroundColor: bg === 'surface' ? tokens.surface : bg === 'subtle' ? tokens.surfaceSubtle : bg === 'bg' ? tokens.bg : bg,
          borderRadius: resolveRadius(rounded),
          borderWidth: border ? 1 : undefined,
          borderColor: border ? tokens.border : undefined,
          flex,
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}

/** gluestack-style VStack primitive */
export function VStack({ children, space = 'md', align, justify, style, ...rest }) {
  return (
    <View
      style={[
        {
          flexDirection: 'column',
          gap: resolveSpace(space) ?? 12,
          alignItems: align,
          justifyContent: justify,
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}

/** gluestack-style HStack primitive */
export function HStack({ children, space = 'sm', align = 'center', justify, wrap, style, ...rest }) {
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          gap: resolveSpace(space) ?? 8,
          alignItems: align,
          justifyContent: justify,
          flexWrap: wrap ? 'wrap' : undefined,
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}

/** gluestack-style Heading primitive */
export function Heading({ children, size = 'lg', tone = 'default', center, style, ...rest }) {
  const { tokens } = useUITheme();
  const sizes = {
    xs: { fontSize: 13.5, lineHeight: 18 },
    sm: { fontSize: 15, lineHeight: 20 },
    md: { fontSize: 17, lineHeight: 22 },
    lg: { fontSize: 19, lineHeight: 25 },
    xl: { fontSize: 22, lineHeight: 28 },
    '2xl': { fontSize: 26, lineHeight: 32 },
  };
  const color =
    tone === 'inverse'
      ? '#FFFFFF'
      : tone === 'primary'
      ? tokens.primary
      : tone === 'muted'
      ? tokens.textMuted
      : tokens.text;

  return (
    <RNText
      style={[
        sizes[size] || sizes.lg,
        {
          fontWeight: '800',
          letterSpacing: -0.35,
          color,
          textAlign: center ? 'center' : undefined,
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </RNText>
  );
}

/** gluestack-style Text primitive */
export function UIText({
  children,
  size = 'sm',
  tone = 'default',
  bold,
  semibold,
  center,
  numberOfLines,
  style,
  ...rest
}) {
  const { tokens } = useUITheme();
  const sizes = {
    '2xs': { fontSize: 10.5, lineHeight: 14 },
    xs: { fontSize: 11.5, lineHeight: 16 },
    sm: { fontSize: 13, lineHeight: 18 },
    md: { fontSize: 14, lineHeight: 20 },
    lg: { fontSize: 15.5, lineHeight: 22 },
  };
  const colorMap = {
    default: tokens.text,
    secondary: tokens.textSecondary,
    muted: tokens.textMuted,
    primary: tokens.primary,
    success: tokens.success,
    warning: tokens.warning,
    danger: tokens.danger,
    inverse: '#FFFFFF',
  };

  return (
    <RNText
      numberOfLines={numberOfLines}
      style={[
        sizes[size] || sizes.sm,
        {
          color: colorMap[tone] || tokens.text,
          fontWeight: bold ? '800' : semibold ? '600' : '500',
          textAlign: center ? 'center' : undefined,
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </RNText>
  );
}

/** gluestack-style Card primitive */
export function Card({ children, variant = 'elevated', p = 'lg', style, ...rest }) {
  const { tokens, isDark } = useUITheme();
  const isOutline = variant === 'outline';
  const isFilled = variant === 'filled';

  return (
    <View
      style={[
        {
          backgroundColor: isFilled ? tokens.surfaceSubtle : tokens.surface,
          borderRadius: 18,
          padding: resolveSpace(p) ?? 16,
          borderWidth: 1,
          borderColor: tokens.border,
          shadowColor: tokens.shadow,
          shadowOffset: { width: 0, height: isOutline || isFilled ? 0 : 4 },
          shadowOpacity: isOutline || isFilled ? 0 : isDark ? 0.28 : 0.05,
          shadowRadius: isOutline || isFilled ? 0 : 12,
          elevation: isOutline || isFilled ? 0 : 2,
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}

/** gluestack-style Badge primitive */
export function Badge({ label, action = 'info', icon, style }) {
  const { tokens } = useUITheme();
  const palette = {
    info: { bg: tokens.primarySoft, border: tokens.primaryBorder, text: tokens.primary },
    success: { bg: tokens.successSoft, border: tokens.successBorder, text: tokens.success },
    warning: { bg: tokens.warningSoft, border: tokens.warningBorder, text: tokens.warning },
    error: { bg: tokens.dangerSoft, border: tokens.dangerBorder, text: tokens.danger },
    muted: { bg: tokens.surfaceSubtle, border: tokens.border, text: tokens.textMuted },
  }[action] || { bg: tokens.primarySoft, border: tokens.primaryBorder, text: tokens.primary };

  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
          paddingHorizontal: 9,
          paddingVertical: 4,
          borderRadius: 999,
          backgroundColor: palette.bg,
          borderWidth: 1,
          borderColor: palette.border,
          alignSelf: 'flex-start',
        },
        style,
      ]}
    >
      {icon ? <Feather name={icon} size={11} color={palette.text} /> : null}
      <RNText style={{ fontSize: 11, fontWeight: '700', color: palette.text }}>{label}</RNText>
    </View>
  );
}

/** gluestack-style Divider primitive */
export function Divider({ my = 'none', style }) {
  const { tokens } = useUITheme();
  return (
    <View
      style={[
        {
          height: StyleSheet.hairlineWidth || 1,
          width: '100%',
          backgroundColor: tokens.border,
          marginVertical: resolveSpace(my) ?? 0,
        },
        style,
      ]}
    />
  );
}

/** gluestack-style Button primitive */
export function UIButton({
  title,
  onPress,
  action = 'primary',
  size = 'md',
  leftIcon,
  rightIcon,
  loading = false,
  disabled = false,
  fullWidth = false,
  style,
}) {
  const { tokens } = useUITheme();

  const variants = {
    primary: { bg: tokens.primary, border: tokens.primary, text: '#FFFFFF' },
    secondary: { bg: tokens.surfaceSubtle, border: tokens.border, text: tokens.text },
    outline: { bg: 'transparent', border: tokens.primary, text: tokens.primary },
    danger: { bg: tokens.dangerSoft, border: tokens.dangerBorder, text: tokens.danger },
    dangerSolid: { bg: tokens.danger, border: tokens.danger, text: '#FFFFFF' },
    ghost: { bg: 'transparent', border: 'transparent', text: tokens.primary },
  };
  const v = variants[action] || variants.primary;
  const padY = size === 'sm' ? 8 : size === 'lg' ? 14 : 11;
  const padX = size === 'sm' ? 12 : size === 'lg' ? 20 : 16;
  const fontSize = size === 'sm' ? 12.5 : size === 'lg' ? 15 : 13.5;

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onPress}
      disabled={disabled || loading}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 7,
          paddingVertical: padY,
          paddingHorizontal: padX,
          borderRadius: 12,
          backgroundColor: v.bg,
          borderWidth: 1,
          borderColor: v.border,
          opacity: disabled ? 0.55 : 1,
          width: fullWidth ? '100%' : undefined,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={v.text} />
      ) : (
        <>
          {leftIcon ? <Feather name={leftIcon} size={fontSize + 1} color={v.text} /> : null}
          <RNText style={{ fontSize, fontWeight: '700', color: v.text }}>{title}</RNText>
          {rightIcon ? <Feather name={rightIcon} size={fontSize + 1} color={v.text} /> : null}
        </>
      )}
    </TouchableOpacity>
  );
}

/** gluestack-style Form Input primitive */
export function UIInput({
  label,
  icon,
  rightElement,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  keyboardType,
  autoCapitalize = 'sentences',
  editable = true,
  style,
}) {
  const { tokens } = useUITheme();

  return (
    <View style={[{ gap: 5 }, style]}>
      {label ? (
        <RNText style={{ fontSize: 12, fontWeight: '700', color: tokens.textSecondary }}>{label}</RNText>
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          borderRadius: 12,
          borderWidth: 1,
          borderColor: tokens.borderStrong,
          backgroundColor: tokens.surfaceSubtle,
          paddingHorizontal: 12,
          minHeight: 44,
        }}
      >
        {icon ? <Feather name={icon} size={15} color={tokens.textMuted} style={{ marginRight: 9 }} /> : null}
        <TextInput
          style={{
            flex: 1,
            fontSize: 14,
            color: tokens.text,
            paddingVertical: 10,
          }}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={tokens.textMuted}
          secureTextEntry={secureTextEntry}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          editable={editable}
        />
        {rightElement}
      </View>
    </View>
  );
}

/** gluestack-style standalone Switch primitive */
export function UISwitch({ value, onValueChange, disabled = false }) {
  const { tokens } = useUITheme();
  return (
    <RNSwitch
      value={Boolean(value)}
      onValueChange={onValueChange}
      disabled={disabled}
      trackColor={{ false: tokens.borderStrong, true: tokens.primary }}
      thumbColor="#FFFFFF"
    />
  );
}

/** gluestack-style Switch Row primitive */
export function UISwitchRow({ icon, iconBg, iconColor, title, description, value, onValueChange, disabled = false }) {
  const { tokens } = useUITheme();

  return (
    <HStack space="md" align="center" justify="space-between" style={{ paddingVertical: 10 }}>
      <HStack space="md" align="center" style={{ flex: 1 }}>
        {icon ? (
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              backgroundColor: iconBg || tokens.primarySoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Feather name={icon} size={17} color={iconColor || tokens.primary} />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <UIText size="md" semibold>{title}</UIText>
          {description ? <UIText size="xs" tone="muted" style={{ marginTop: 1 }}>{description}</UIText> : null}
        </View>
      </HStack>
      <UISwitch value={value} onValueChange={onValueChange} disabled={disabled} />
    </HStack>
  );
}

/** Reusable themed inline feedback banner */
export function FeedbackBanner({ type = 'info', text, onDismiss, style }) {
  const { tokens } = useUITheme();
  if (!text) return null;
  const map = {
    success: { bg: tokens.successSoft, border: tokens.successBorder, icon: 'check-circle', color: tokens.success, tone: 'success' },
    error: { bg: tokens.dangerSoft, border: tokens.dangerBorder, icon: 'alert-circle', color: tokens.danger, tone: 'danger' },
    warning: { bg: tokens.warningSoft, border: tokens.warningBorder, icon: 'alert-triangle', color: tokens.warning, tone: 'warning' },
    info: { bg: tokens.primarySoft, border: tokens.primaryBorder, icon: 'info', color: tokens.primary, tone: 'primary' },
  };
  const cfg = map[type] || map.info;

  return (
    <Box
      px="md"
      py="sm"
      rounded="md"
      style={[
        {
          backgroundColor: cfg.bg,
          borderWidth: 1,
          borderColor: cfg.border,
        },
        style,
      ]}
    >
      <HStack space="sm" align="center">
        <Feather name={cfg.icon} size={15} color={cfg.color} />
        <UIText size="xs" semibold tone={cfg.tone} style={{ flex: 1 }}>
          {text}
        </UIText>
        {onDismiss ? (
          <TouchableOpacity onPress={onDismiss} style={{ padding: 2 }}>
            <Feather name="x" size={14} color={cfg.color} />
          </TouchableOpacity>
        ) : null}
      </HStack>
    </Box>
  );
}

/** Reusable screen sub-header with back arrow */
export function ScreenHeader({ title, subtitle, onBack, rightElement }) {
  const { tokens } = useUITheme();
  return (
    <Box
      px="lg"
      py="md"
      bg="surface"
      style={{ borderBottomWidth: 1, borderBottomColor: tokens.border }}
    >
      <HStack space="md" align="center" justify="space-between">
        <HStack space="md" align="center" style={{ flex: 1 }}>
          {onBack ? (
            <TouchableOpacity
              onPress={onBack}
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                backgroundColor: tokens.surfaceSubtle,
                alignItems: 'center',
                justifyContent: 'center',
              }}
              accessibilityLabel="Go back"
            >
              <Feather name="arrow-left" size={18} color={tokens.text} />
            </TouchableOpacity>
          ) : null}
          <View style={{ flex: 1 }}>
            <Heading size="md" numberOfLines={1}>{title}</Heading>
            {subtitle ? <UIText size="xs" tone="muted" numberOfLines={1}>{subtitle}</UIText> : null}
          </View>
        </HStack>
        {rightElement || null}
      </HStack>
    </Box>
  );
}

/** Reusable empty / error state card */
export function StatusStateCard({
  icon = 'info',
  tone = 'muted',
  title,
  description,
  actionLabel,
  actionIcon,
  onAction,
  secondaryLabel,
  onSecondaryAction,
  style,
}) {
  const { tokens } = useUITheme();
  const iconBg =
    tone === 'danger' ? tokens.dangerSoft : tone === 'primary' ? tokens.primarySoft : tokens.surfaceSubtle;
  const iconColor =
    tone === 'danger' ? tokens.danger : tone === 'primary' ? tokens.primary : tokens.textMuted;

  return (
    <Card p="2xl" variant="outline" style={style}>
      <VStack space="sm" align="center">
        <Box p="md" rounded="full" bg={iconBg}>
          <Feather name={icon} size={26} color={iconColor} />
        </Box>
        {title ? <Heading size="md" center>{title}</Heading> : null}
        {description ? <UIText size="sm" tone="muted" center>{description}</UIText> : null}
        {(actionLabel || secondaryLabel) ? (
          <HStack space="sm" style={{ marginTop: 4 }}>
            {secondaryLabel && onSecondaryAction ? (
              <UIButton title={secondaryLabel} size="sm" action="secondary" onPress={onSecondaryAction} />
            ) : null}
            {actionLabel && onAction ? (
              <UIButton title={actionLabel} size="sm" leftIcon={actionIcon} onPress={onAction} />
            ) : null}
          </HStack>
        ) : null}
      </VStack>
    </Card>
  );
}

/** React Native Reusables / gluestack-style Pressable Menu List Item */
export function MenuListItem({
  icon,
  iconBg,
  iconColor,
  title,
  subtitle,
  badgeText,
  destructive = false,
  onPress,
  isLast = false,
}) {
  const { tokens } = useUITheme();

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={onPress}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingVertical: 13,
          paddingHorizontal: 14,
          gap: 12,
        }}
      >
        <HStack space="md" align="center" style={{ flex: 1 }}>
          <View
            style={{
              width: 38,
              height: 38,
              borderRadius: 11,
              backgroundColor: iconBg || (destructive ? tokens.dangerSoft : tokens.primarySoft),
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Feather name={icon} size={18} color={iconColor || (destructive ? tokens.danger : tokens.primary)} />
          </View>
          <View style={{ flex: 1 }}>
            <UIText size="md" semibold tone={destructive ? 'danger' : 'default'}>
              {title}
            </UIText>
            {subtitle ? (
              <UIText size="xs" tone="muted" style={{ marginTop: 1 }} numberOfLines={1}>
                {subtitle}
              </UIText>
            ) : null}
          </View>
        </HStack>

        <HStack space="xs" align="center">
          {badgeText ? <Badge label={badgeText} action="info" /> : null}
          <Feather name="chevron-right" size={16} color={destructive ? tokens.danger : tokens.textMuted} />
        </HStack>
      </TouchableOpacity>
      {!isLast ? <Divider style={{ marginLeft: 64 }} /> : null}
    </>
  );
}

/** Skeleton loading block */
export function SkeletonBox({ width = '100%', height = 16, radius = 8, style }) {
  const { tokens } = useUITheme();
  return (
    <View
      style={[
        {
          width,
          height,
          borderRadius: radius,
          backgroundColor: tokens.surfaceSubtle,
        },
        style,
      ]}
    />
  );
}
