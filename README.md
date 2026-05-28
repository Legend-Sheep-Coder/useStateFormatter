# useStateFormatter

> 一键把"变量名 + 初始值"翻译成完整的 React `useState` 声明，TypeScript 下还会自动生成精准的 `interface`，并复制到剪贴板。

## ✨ 为什么用它

写 React 代码最重复的动作就是：

```ts
const [user, setUser] = useState<IUser>({ ... });

interface IUser { ... }
```

变量名要写两遍、setter 函数要拼一遍、interface 还得对照初始值一行行打。**useStateFormatter** 把这一整套体力活压缩到一次按键。

## 🚀 功能特性

- ⚡ **一键转换**：选中文本 → `Ctrl+U` → 生成完整 `useState` 声明
- 🎯 **精准类型推断**：自动识别基本类型 / 对象 / 数组 / 嵌套结构
- 🧬 **接口自动生成**：TypeScript 文件中根据初始值生成 `interface`，并自动复制到剪贴板
- 🧩 **数组对象支持**（v0.0.8 新增）：`[{a:1, b:"2"}]` 不再降级为 `any[]`，会生成 `IItem[]` + 完整 interface
- 🔀 **多 shape 合并**（v0.0.8 新增）：同数组多个对象结构不一致时，自动合并并把缺失字段标记为可选
- 🪆 **任意深度嵌套**：嵌套对象、嵌套数组、混合类型数组都能精准生成
- 🐫 **智能命名**：自动驼峰化、自动生成 setter
- 📋 **剪贴板集成**：interface 自动入剪贴板，粘贴即用

## 📦 安装

### 方式一：VSIX 安装（推荐 Cursor / VS Code）

1. 下载 [Releases](https://github.com/Legend-Sheep-Coder/useStateFormatter/releases) 中最新的 `.vsix`
2. 命令面板执行 `Extensions: Install from VSIX...`，选择刚刚下载的文件
3. 或在终端执行：
   ```bash
   # VS Code
   code --install-extension useStateFormatter-0.0.8.vsix
   # Cursor
   cursor --install-extension useStateFormatter-0.0.8.vsix
   ```

### 方式二：从应用市场安装

1. 打开 VS Code / Cursor
2. 扩展视图（`Ctrl+Shift+X`）
3. 搜索 `useStateFormatter`
4. 点击 **Install**

## 🛠 使用

选中符合 `变量名(初始值)` 格式的文本，按 **`Ctrl+U`** 即可。

### 1. 基本类型

| 选中文本 | 生成 |
|---|---|
| `count(0)` | `const [count, setCount] = useState<number>(0);` |
| `name("alice")` | `const [name, setName] = useState<string>("alice");` |
| `loading(true)` | `const [loading, setLoading] = useState<boolean>(true);` |
| `data()` | `const [data, setData] = useState<any>();` |

### 2. 变量命名规则

```ts
// 单词紧贴 → 原样
helloworld()  → const [helloworld, setHelloworld] = useState();

// 空格分隔 → camelCase
hello world() → const [helloWorld, setHelloWorld] = useState();

// 下划线/连字符 → camelCase（连字符会警告）
user_name()   → const [userName, setUserName] = useState();
```

### 3. 对象类型 → 自动生成嵌套 interface

选中：

```ts
helloWorld({
    address: 'address',
    area: 100,
    arr: [1, "2"],
    user: {
        name: 'wryang',
        age: 66,
        address: { city: 'city', isFinite: true }
    }
})
```

生成（剪贴板里有完整 interface）：

```ts
const [helloWorld, setHelloWorld] = useState<IHelloWorld>({ ... });

interface IAddress {
    city: string;
    isFinite: boolean;
}

interface IUser {
    name: string;
    age: number;
    address: IAddress;
}

interface IHelloWorld {
    address: string;
    area: number;
    arr: (number | string)[];
    user: IUser;
}
```

### 4. 数组类型 → v0.0.8 全新升级

| 选中 | 生成的 `useState<>` 类型 | 自动生成的 interface |
|---|---|---|
| `nums([1, 2, 3])` | `number[]` | — |
| `mix([1, "x"])` | `(number \| string)[]` | — |
| `users([{a:1, b:"2"}])` | `IUser[]` | `interface IUser { a: number; b: string; }` |
| `users([{name:"a"}, {name:"b", age:1}])` | `IUser[]` | `name: string; age?: number;`（缺失字段自动可选） |
| `matrix([[1,2],[3]])` | `number[][]` | — |
| `grid([[{a:1}]])` | `IGrid[][]` | `interface IGrid { a: number; }` |
| `records([{tags:[{id:1, label:"x"}]}])` | `IRecord[]` | 嵌套生成 `IRecord` + `ITag` |
| `mixed([1, "x", {a:1}])` | `(IMixed \| number \| string)[]` | `interface IMixed { a: number; }` |

> ⚠️ v0.0.7 及更早版本，数组中包含对象时会被粗暴降级为 `any[]`。**v0.0.8 起完全修复**。

## ⌨️ 快捷键

| 操作 | 快捷键 |
|---|---|
| 转换选中文本 | `Ctrl+U` |
| 命令面板 | `Format to useState` |
| 右键菜单 | `Format to useState` |

## 📋 工作流建议

1. 写变量名 + 草稿初始值，用 `()` 包裹
2. 选中这段文本
3. `Ctrl+U` — 转换 + interface 自动入剪贴板
4. 跳到文件顶部 / 类型文件，`Ctrl+V` 粘贴 interface

## 🧠 类型推断规则

- **基本类型**：直接识别 `string` / `number` / `boolean`
- **对象**：递归生成 `I<PascalKey>` 接口，嵌套对象 → 嵌套接口
- **数组**：
  - 同质对象数组 → 合并 shape，生成单个 interface
  - 异质对象数组 → 合并所有字段，缺失字段标记 `?: optional`，同字段多类型用联合
  - 混合基本类型 → `(A | B)[]`
  - 嵌套数组 → `T[][]`
- **空数组 / 空值** → `any[]` / `any`
- 接口依赖关系自动拓扑排序，保证先定义后引用

## 🐛 反馈与贡献

欢迎提 [Issue](https://github.com/Legend-Sheep-Coder/useStateFormatter/issues) 或 PR。

## 📝 更新日志

详见 [CHANGELOG.md](CHANGELOG.md)。

## 📄 License

[MIT](LICENSE) © 2169761366
