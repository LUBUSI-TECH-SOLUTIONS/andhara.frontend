import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

interface PaginationProps {
  pageIndex: number
  pageSize: number
  hasNextPage: boolean
  onPageChange: (pageIndex: number) => void
  onPageSizeChange: (pageSize: number) => void
  isLoading: boolean
}

export const Pagination = ({
  pageIndex,
  pageSize,
  hasNextPage,
  onPageChange,
  onPageSizeChange,
  isLoading,
}: PaginationProps) => {
  return (
    <section className="flex flex-col sm:flex-row items-center justify-end space-y-2 sm:space-y-0 py-4">
      <div className="flex items-center space-x-2">
        <div className="flex items-center space-x-2">
          <p className="text-sm font-medium">Filas por página</p>
          <Select
            value={pageSize.toString()}
            onValueChange={(value) => onPageSizeChange(Number(value))}
            disabled={isLoading}
          >
            <SelectTrigger className="h-8 w-[70px]">
              <SelectValue placeholder={pageSize.toString()} />
            </SelectTrigger>
            <SelectContent side="top">
              {[5, 10, 20, 50].map((size) => (
                <SelectItem key={size} value={size.toString()}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center space-x-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onPageChange(pageIndex - 1)}
            disabled={pageIndex === 0 || isLoading}
          >
            Anterior
          </Button>
          <span className="text-sm">Página {pageIndex + 1}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onPageChange(pageIndex + 1)}
            disabled={!hasNextPage || isLoading}
          >
            Siguiente
          </Button>
        </div>
      </div>
    </section>
  )
}
