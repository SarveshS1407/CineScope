export type NativeBackAction = 'back' | 'home' | 'exit';

export function resolveNativeBackAction(input: {
  pathname: string;
  historyLength: number;
  webViewCanGoBack: boolean;
}): NativeBackAction {
  if (input.webViewCanGoBack || input.historyLength > 1) return 'back';

  const appPath = input.pathname.replace(/\/+$/, '') || '/';
  return appPath === '/' ? 'exit' : 'home';
}
