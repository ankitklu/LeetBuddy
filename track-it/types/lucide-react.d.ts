declare module "lucide-react" {
  import * as React from "react"
  export interface IconProps extends React.SVGProps<SVGSVGElement> {
    color?: string
    size?: number | string
    strokeWidth?: number | string
  }
  export const LogIn: React.FC<IconProps>
  export const User: React.FC<IconProps>
  export const BarChart2: React.FC<IconProps>
  export const BookOpen: React.FC<IconProps>
  export const Bell: React.FC<IconProps>
  export const ChevronRight: React.FC<IconProps>
  export const ChevronUp: React.FC<IconProps>
  export const ChevronDown: React.FC<IconProps>
  export const SparkleIcon: React.FC<IconProps>
}


