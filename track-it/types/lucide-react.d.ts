declare module "lucide-react" {
  import * as React from "react"
  export interface IconProps extends React.SVGProps<SVGSVGElement> {
    color?: string
    size?: number | string
    strokeWidth?: number | string
  }
  export const LogIn: React.FC<IconProps>
}


