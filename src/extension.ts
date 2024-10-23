import * as vscode from 'vscode';

export function activate(context: vscode.ExtensionContext) {
    console.log('useStateConverter extension is now active!');

    let disposable = vscode.commands.registerCommand('useStateFormatter.formatUseState', async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            vscode.window.showErrorMessage('光标请先聚焦在编辑器上!');
            return;
        }

        const document = editor.document;
        const languageId = document.languageId; // 获取当前文件的语言标识
        const isTypeScript = languageId === 'typescript' || languageId === 'typescriptreact';
        const isJavaScript = languageId === 'javascript' || languageId === 'javascriptreact';

        if (!isTypeScript && !isJavaScript) {
            vscode.window.showErrorMessage('当前文件类型不支持! 仅支持 JavaScript 或 TypeScript 文件.');
            return;
        }

        const selection = editor.selection;
        const selectedText = editor.document.getText(selection).trim();

        if (!selectedText) {
            vscode.window.showErrorMessage('呆瓜你还没有选中任何文本!');
            return;
        }

        // 更新后的正则表达式，允许括号内为空
        const variableNameRegex = /^([A-Za-z][A-Za-z0-9 _-]*?)(?:\(([^()]*)\))?$/;
        if (!variableNameRegex.test(selectedText)) {
            vscode.window.showErrorMessage('选中的文本不符合变量名格式!');
            return;
        }

        console.log(`Selected text: "${selectedText}"`);

        const { transformedText, interfaceCode } = convertToUseState(selectedText, isTypeScript);

        if (isTypeScript && interfaceCode) {
            try {
                // 复制接口代码到剪贴板
                await vscode.env.clipboard.writeText(interfaceCode);
                vscode.window.showInformationMessage('useState 已生成，并且 interface 类型定义已复制到剪贴板!');
            } catch (error) {
                vscode.window.showErrorMessage('生成 interface 时出错，请检查日志!');
                console.error(error);
            }
        } else {
            vscode.window.showInformationMessage('useState 已生成!');
        }

        editor.edit(editBuilder => {
            editBuilder.replace(selection, transformedText);
        }).then(success => {
            if (!success) {
                vscode.window.showErrorMessage('生成 useState 失败!');
            }
        });
    });

    context.subscriptions.push(disposable);
}

export function deactivate() {}

/**
 * 将输入转换为 React useState 声明，并根据需要生成接口
 * @param input 选中的文本
 * @param isTypeScript 当前文件是否为 TypeScript
 * @returns useState 声明字符串和可选的接口代码
 */
function convertToUseState(input: string, isTypeScript: boolean): { transformedText: string, interfaceCode: string | null } {
    if (!input) { return { transformedText: '', interfaceCode: null }; }

    let variablePart: string;
    let initialValue: string | null = null;

    // 使用更新后的正则表达式
    const regex = /^([A-Za-z][A-Za-z0-9 _-]*?)(?:\(([^()]*)\))?$/;
    const match = input.match(regex);

    if (match) {
        variablePart = match[1].trim();
        initialValue = match[2].trim();
        // 如果括号内为空，则将初始值设置为 null
        if (initialValue === "") {
            initialValue = null;
        }
    } else {
        variablePart = input;
    }

    let variableName: string;
    let setterName: string;

    if (variablePart.includes(' ')) {
        // 包含空格，转换为 PascalCase
        const pascalCaseWord = toPascalCase(variablePart);
        // 生成 camelCase 的状态变量名
        variableName = pascalCaseWord.charAt(0).toLowerCase() + pascalCaseWord.slice(1);
        // 生成 setter 函数名，例如 'setUserName'
        setterName = `set${pascalCaseWord}`;
    } else if (variablePart.includes('_') || variablePart.includes('-')) {
        // 包含下划线或连字符，转换为 camelCase
        variableName = toCamelCase(variablePart);
        // 生成 setter 函数名，首字母大写
        setterName = `set${capitalizeFirstLetter(variableName)}`;
    } else {
        // 单个单词，按常规处理
        variableName = toCamelCase(variablePart);
        setterName = `set${capitalizeFirstLetter(variableName)}`;
    }

    let interfaceCode: string | null = null;
    let useStateType = 'any';
    let collectedInterfaces: { [key: string]: InterfaceDefinition } = {};

    if (initialValue !== null && isTypeScript) {
        const detectedType = detectType(initialValue);
        if (detectedType.startsWith('array')) {
            // 处理数组类型
            const arrayTypes = extractArrayTypes(initialValue);
            if (arrayTypes.includes('object') || arrayTypes.includes('any')) {
                useStateType = 'any[]';
            } else {
                // 移除重复类型
                const uniqueTypes = Array.from(new Set(arrayTypes));
                if (uniqueTypes.length === 0) {
                    // 处理空数组的情况
                    useStateType = 'any[]';
                } else if (uniqueTypes.length === 1) {
                    useStateType = `${uniqueTypes[0]}[]`;
                } else {
                    useStateType = `(${uniqueTypes.join(' | ')})[]`;
                }
            }
        } else if (detectedType === 'object') {
            // 解析对象并生成接口
            const interfaceName = generateInterfaceName(setterName.replace(/^set/, ''));
            const parsedInterfaces = parseObjectRecursive(initialValue, interfaceName);
            if (parsedInterfaces) {
                collectedInterfaces = parsedInterfaces;
                useStateType = interfaceName;
            }
        } else {
            // 使用检测到的类型
            useStateType = detectedType;
        }
    }

    let useStateContent: string;
    if (isTypeScript) {
        if (initialValue !== null) {
            useStateContent = `useState<${useStateType}>(${initialValue})`;
        } else {
            useStateContent = `useState<${useStateType}>()`;
        }
    } else {
        if (initialValue !== null) {
            useStateContent = `useState(${initialValue})`;
        } else {
            useStateContent = `useState()`;
        }
    }

    // 生成完整的 useState 声明
    const transformedText = `const [${variableName}, ${setterName}] = ${useStateContent};`;

    if (isTypeScript && Object.keys(collectedInterfaces).length > 0) {
        // 按照定义顺序生成接口代码，确保依赖的接口先定义
        const orderedInterfaces = orderInterfaces(collectedInterfaces);
        interfaceCode = orderedInterfaces.map(iface => generateInterfaceString(iface)).join('\n\n');
    }

    return { transformedText, interfaceCode };
}

/**
 * 检测初始值的类型
 * @param value 初始值字符串
 * @returns 类型字符串，如 'number', 'string', 'boolean', 'object', 'array:number', 'array:string', 'array:any'
 */
function detectType(value: string): string {
    const trimmed = value.trim();
    // 检查字符串 (以引号开始和结束)
    if (/^(['"`]).*\1$/.test(trimmed)) {
        return 'string';
    }
    // 检查数字
    if (!isNaN(Number(trimmed))) {
        return 'number';
    }
    // 检查布尔值
    if (trimmed === 'true' || trimmed === 'false') {
        return 'boolean';
    }
    // 检查数组
    if (/^\[[\s\S]*\]$/.test(trimmed)) {
        return 'array';
    }
    // 检查对象
    if (/^\{[\s\S]*\}$/.test(trimmed)) {
        return 'object';
    }
    // 默认类型为 any
    return 'any';
}

interface InterfaceDefinition {
    name: string;
    properties: { [key: string]: string };
}

/**
 * 递归解析对象字面量，生成接口定义
 * @param objLiteral 对象字面量字符串
 * @param interfaceName 当前对象的接口名称
 * @param collectedInterfaces 已收集的接口定义
 * @returns 收集到的所有接口定义
 */
function parseObjectRecursive(objLiteral: string, interfaceName: string, collectedInterfaces: { [key: string]: InterfaceDefinition } = {}): { [key: string]: InterfaceDefinition } | null {
    try {
        // 使用 Function 构造器解析对象字面量
        const obj = Function(`"use strict"; return (${objLiteral});`)();
        if (typeof obj !== 'object' || obj === null) { return null; }

        const properties: { [key: string]: string } = {};

        for (const key in obj) {
            if (Object.prototype.hasOwnProperty.call(obj, key)) {
                const value = obj[key];
                const type = inferTypeFromValue(value, key, interfaceName, collectedInterfaces);
                properties[key] = type;
            }
        }

        // 保存当前接口
        collectedInterfaces[interfaceName] = {
            name: interfaceName,
            properties
        };

        return collectedInterfaces;
    } catch (error) {
        console.error('解析对象字面量失败:', error);
        return null;
    }
}

/**
 * 根据值推断类型，并处理嵌套对象或数组
 * @param value 任意值
 * @param key 当前属性名
 * @param parentInterfaceName 父接口名称
 * @param collectedInterfaces 已收集的接口定义
 * @returns 类型字符串
 */
function inferTypeFromValue(value: any, key: string, parentInterfaceName: string, collectedInterfaces: { [key: string]: InterfaceDefinition }): string {
    if (typeof value === 'string') {
        return 'string';
    }
    if (typeof value === 'number') {
        return 'number';
    }
    if (typeof value === 'boolean') {
        return 'boolean';
    }
    if (Array.isArray(value)) {
        if (value.length === 0) {
            return 'any[]';
        }
        const types = value.map(item => {
            if (typeof item === 'object' && item !== null) {
                // 如果数组中有对象，返回 'any'
                return 'any';
            }
            return inferTypeFromValue(item, singularize(key), parentInterfaceName, collectedInterfaces).replace('[]', '');
        });
        // 移除重复类型
        const uniqueTypes = Array.from(new Set(types));
        if (uniqueTypes.includes('any')) {
            return 'any[]';
        }
        const typeString = uniqueTypes.length === 1 ? `${uniqueTypes[0]}[]` : `(${uniqueTypes.join(' | ')})[]`;
        return typeString;
    }
    if (typeof value === 'object' && value !== null) {
        // 生成一个新的接口名称
        const nestedInterfaceName = generateInterfaceName(key);
        // 递归解析嵌套对象
        parseObjectRecursive(JSON.stringify(value), nestedInterfaceName, collectedInterfaces);
        return nestedInterfaceName;
    }
    return 'any';
}

/**
 * 提取数组中所有元素的类型
 * @param arrayLiteral 数组字面量字符串
 * @returns 类型数组
 */
function extractArrayTypes(arrayLiteral: string): string[] {
    try {
        const arr = Function(`"use strict"; return (${arrayLiteral});`)();
        if (!Array.isArray(arr)) {
            return ['any'];
        }
        const types = arr.map(item => {
            if (typeof item === 'object' && item !== null) {
                return 'object';
            }
            if (Array.isArray(item)) {
                return 'array';
            }
            return typeof item;
        });
        return types;
    } catch (error) {
        console.error('解析数组字面量失败:', error);
        return ['any'];
    }
}

/**
 * 生成接口名称，确保首字母大写，并确保唯一性
 * @param baseName 基础名称
 * @returns 接口名称
 */
function generateInterfaceName(baseName: string): string {
    // 去除可能的复数形式（简单处理）
    const singularName = singularize(baseName);
    // 转换为 PascalCase 并添加前缀 'I'
    return `I${toPascalCase(singularName)}`;
}

/**
 * 生成接口字符串
 * @param iface 接口定义
 * @returns 接口字符串
 */
function generateInterfaceString(iface: InterfaceDefinition): string {
    let interfaceStr = `interface ${iface.name} {\n`;
    for (const prop in iface.properties) {
        if (Object.prototype.hasOwnProperty.call(iface.properties, prop)) {
            const type = iface.properties[prop];
            interfaceStr += `    ${prop}: ${type};\n`;
        }
    }
    interfaceStr += `}`;
    return interfaceStr;
}

/**
 * 确保接口定义的顺序，先定义依赖的接口
 * @param interfaces 接口定义集合
 * @returns 按顺序排列的接口定义数组
 */
function orderInterfaces(interfaces: { [key: string]: InterfaceDefinition }): InterfaceDefinition[] {
    const ordered: InterfaceDefinition[] = [];
    const visited: { [key: string]: boolean } = {};

    function visit(ifaceName: string) {
        if (visited[ifaceName]) { return; }
        visited[ifaceName] = true;

        const iface = interfaces[ifaceName];
        if (!iface) { return; }

        for (const prop in iface.properties) {
            const type = iface.properties[prop];
            // 如果类型是自定义接口，则先访问该接口
            const customTypeMatch = /^I[A-Z][A-Za-z0-9]*$/.test(type);
            const arrayMatch = /^I[A-Z][A-Za-z0-9]*\[\]$/.test(type);
            if (customTypeMatch) {
                visit(type);
            }
            if (arrayMatch) {
                const elementType = type.slice(0, -2);
                visit(elementType);
            }
        }

        ordered.push(iface);
    }

    for (const ifaceName in interfaces) {
        if (Object.prototype.hasOwnProperty.call(interfaces, ifaceName)) {
            visit(ifaceName);
        }
    }

    return ordered;
}

/**
 * 将字符串转换为 PascalCase（大驼峰）格式。
 * 仅在以空格或下划线、连字符分隔的词组中使用。
 * 例如：
 *   - "user name" -> "UserName"
 *   - "user_name" -> "UserName"
 *   - "user-name" -> "UserName"
 * 
 * @param str 要转换的字符串
 * @returns PascalCase 格式的字符串
 */
function toPascalCase(str: string): string {
    return str
        .split(/[\s_-]+/) // 按空格、下划线或连字符拆分
        .map(word => capitalizeFirstLetter(word))
        .join('');
}

/**
 * 将字符串转换为 camelCase（小驼峰）格式。
 * 例如：
 *   - "user name" -> "userName"
 *   - "user_name" -> "userName"
 *   - "user-name" -> "userName"
 * 
 * @param str 要转换的字符串
 * @returns camelCase 格式的字符串
 */
function toCamelCase(str: string): string {
    const pascalCase = toPascalCase(str);
    return pascalCase.charAt(0).toLowerCase() + pascalCase.slice(1);
}

/**
 * 将字符串的首字母转换为大写。
 * 
 * @param str 要处理的字符串
 * @returns 首字母大写的字符串
*/
function capitalizeFirstLetter(str: string): string {
    if (!str) { return ''; }
    return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * 将复数形式转换为单数形式（简单处理，仅去除结尾的 's'）
 * @param str 复数形式的字符串
 * @returns 单数形式的字符串
 */
function singularize(str: string): string {
    if (str.endsWith('ies')) {
        return str.slice(0, -3) + 'y';
    }
    if (str.endsWith('ses') || str.endsWith('shes') || str.endsWith('ches')) {
        return str.slice(0, -2);
    }
    if (str.endsWith('s') && str.length > 1) {
        return str.slice(0, -1);
    }
    return str;
}
//npm run compile
//vsce publish patch