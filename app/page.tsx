import { BottomTabBar } from "@/components/ui/bottom-tab-bar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { FrostedCard } from "@/components/ui/frosted-card";
import { ProgressBar } from "@/components/ui/progress-bar";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <main className="flex-1 space-y-6 px-5 pt-10 pb-6">
        <header className="space-y-1">
          <p className="font-mono text-xs tracking-widest text-text-muted uppercase">
            barrio
          </p>
          <h1 className="text-3xl font-semibold tracking-tight lowercase">
            esta semana en tu comunidad
          </h1>
          <p className="text-text-muted">
            proponé un plan, sumate a uno o avisá que vas.
          </p>
        </header>

        <div className="flex gap-2">
          <Chip selected>todos</Chip>
          <Chip>esta semana</Chip>
          <Chip>para vos</Chip>
        </div>

        <Card className="space-y-3">
          <p className="text-sm text-text-muted">próximo plan</p>
          <p className="text-lg font-medium">asado de los viernes</p>
          <ProgressBar value={12} max={20} />
          <p className="text-sm text-text-muted">12 de 20 lugares ocupados</p>
        </Card>

        <FrostedCard className="space-y-2">
          <p className="text-sm text-highlight">por qué te lo mostramos</p>
          <p className="text-text-primary">
            va gente de tu barrio y ya confirmaron dos amigos.
          </p>
        </FrostedCard>

        <Button variant="primary" className="w-full">
          proponé un plan
        </Button>
      </main>

      <BottomTabBar active="semana" />
    </div>
  );
}
