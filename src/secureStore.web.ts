export const getItemAsync = async (key: string) => typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
export const setItemAsync = async (key: string, value: string) => { if (typeof localStorage !== 'undefined') localStorage.setItem(key, value); };
