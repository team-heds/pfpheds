<template>
  <AdminLayout>
    <template #header>
      <PageHeader 
        class="si-page-header"
        title="Dashboard RM Soins Infirmiers" 
        subtitle="Vue d'ensemble de vos modules et enseignements SI"
        icon="pi pi-chart-line"
      />
    </template>

    <div class="dashboard-rm si-admin-screen">
      <!-- Loading spinner -->
      <div v-if="loading" class="loading-container">
        <ProgressSpinner />
        <p>Chargement des données...</p>
      </div>

      <div v-else class="dashboard-grid">
        
        <!-- ═══ STATISTIQUES ═══ -->
        <div class="stats-row">
          <div class="stat-card stat-card--blue">
            <div class="stat-card__icon"><i class="pi pi-book"></i></div>
            <div class="stat-card__body">
              <span class="stat-card__value">{{ modulesCount }}</span>
              <span class="stat-card__label">Modules gérés</span>
              <div class="stat-card__badges">
                <span class="stat-pill stat-pill--green">{{ activeModulesCount }} 1ère</span>
                <span class="stat-pill stat-pill--amber">{{ draftModulesCount }} 2ème</span>
                <span class="stat-pill stat-pill--slate">{{ archivedModulesCount }} 3ème</span>
              </div>
            </div>
          </div>

          <div class="stat-card stat-card--amber">
            <div class="stat-card__icon"><i class="pi pi-clock"></i></div>
            <div class="stat-card__body">
              <span class="stat-card__value">{{ totalHours }}h</span>
              <span class="stat-card__label">Heures contact</span>
              <div class="stat-card__badges">
                <span class="stat-pill stat-pill--green">{{ hoursAssigned }}h assignées</span>
              </div>
            </div>
          </div>

          <div class="stat-card" :class="completionPercent >= 80 ? 'stat-card--emerald' : completionPercent >= 50 ? 'stat-card--amber' : 'stat-card--red'">
            <div class="stat-card__icon"><i class="pi pi-chart-pie"></i></div>
            <div class="stat-card__body">
              <span class="stat-card__value">{{ completionPercent }}%</span>
              <span class="stat-card__label">Assignation</span>
              <div class="progress-track">
                <div class="progress-track__fill" :style="{ width: completionPercent + '%' }"></div>
              </div>
            </div>
          </div>
        </div>

        <!-- ═══ MES MODULES ═══ -->
        <section class="card-section">
          <div class="card-section__header">
            <div class="card-section__title">
              <i class="pi pi-book"></i>
              <h3>Mes Modules</h3>
              <Badge :value="myModules.length" severity="success" />
            </div>
          </div>
          <div class="modules-grid">
            <div v-for="module in myModules" :key="module.id" class="module-card">
              <div class="module-card__left">
                <span class="module-card__number">{{ module.number }}</span>
              </div>
              <div class="module-card__body">
                <h4 class="module-card__title">{{ module.title }}</h4>
                <div class="module-card__tags">
                  <Tag :value="`Année ${module.year}`" severity="info" />
                  <span v-if="module.credits" class="module-card__detail">{{ module.credits }} ECTS</span>
                  <span v-if="module.heures_contact" class="module-card__detail">{{ module.heures_contact }}h</span>
                </div>
                <div class="module-card__roles">
                  <Tag v-if="module.responsable_email === authStore.user?.email" value="Responsable" severity="success" />
                  <Tag v-if="module.coordinateur?.split(',').map(e => e.trim().toLowerCase()).includes(authStore.user?.email?.toLowerCase())" value="Coordinateur" severity="warning" />
                </div>
              </div>
              <div class="module-card__actions">
                <Button icon="pi pi-cog" :aria-label="`Gérer le module ${module.number}`" severity="primary" rounded @click="manageModule(module)" v-tooltip.top="'Gérer'" />
                <Button icon="pi pi-calendar" :aria-label="`Voir le planning du module ${module.number}`" severity="info" rounded outlined @click="viewPlanning(module)" v-tooltip.top="'Planning'" />
              </div>
            </div>
            <div v-if="myModules.length === 0" class="empty-state">
              <i class="pi pi-inbox"></i>
              <p>Aucun module dont vous êtes responsable ou coordinateur</p>
              <small>Contactez l'administrateur pour vous assigner des modules</small>
            </div>
          </div>
        </section>

        <section class="card-section card-section--accent">
          <div class="card-section__header">
            <div class="card-section__title">
              <i class="pi pi-thumbs-up"></i>
              <h3>Postulations de mes modules</h3>
              <Badge :value="postulationRows.length" severity="warning" />
            </div>
            <div class="card-section__toolbar">
              <Button
                icon="pi pi-refresh"
                aria-label="Rafraîchir les votes de postulation"
                text
                rounded
                @click="refreshRmPostulationVotes"
                :loading="loadingPostulations"
                v-tooltip.top="'Rafraîchir les votes'"
              />
            </div>
          </div>

          <div v-if="loadingPostulations" class="text-center py-4">
            <ProgressSpinner style="width: 30px; height: 30px" />
          </div>

          <div v-else-if="postulationRows.length === 0" class="empty-state-small">
            <i class="pi pi-check-circle"></i>
            <p>Aucune postulation en attente sur vos modules.</p>
          </div>

          <div v-else class="rm-postulation-table-wrap">
            <table class="rm-postulation-table">
              <thead>
                <tr>
                  <th>Module</th>
                  <th>Créneau</th>
                  <th>Classe</th>
                  <th>Votants</th>
                  <th>Choix RM</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in postulationRows" :key="row.slotId">
                  <td>
                    <strong>{{ row.moduleNumber }}</strong>
                    <div class="text-500">{{ row.moduleTitle }}</div>
                    <div class="rm-course-title">{{ row.courseTitle }}</div>
                  </td>
                  <td>
                    <div>S{{ row.weekNumber }} • {{ row.dayLabel }}</div>
                    <div class="text-500">{{ row.timeRange }}</div>
                  </td>
                  <td>{{ row.classCode || '—' }}</td>
                  <td>
                    <div v-if="row.voters.length" class="rm-voters-list">
                      <Tag
                        v-for="voter in row.voters"
                        :key="`${row.slotId}_${voter.id}`"
                        :value="voter.name"
                        severity="info"
                      />
                    </div>
                    <span v-else class="text-500">Aucun vote</span>
                  </td>
                  <td>
                    <MultiSelect
                      v-model="row.selectedTeacherIds"
                      :options="row.voterOptions"
                      optionLabel="label"
                      optionValue="value"
                      display="chip"
                      placeholder="Choisir enseignant(s)"
                      :disabled="!row.voterOptions.length"
                      class="rm-postulation-select"
                      :aria-label="`Choisir les enseignants pour ${row.courseTitle}`"
                    />
                  </td>
                  <td>
                    <Button
                      label="Assigner"
                      icon="pi pi-check"
                      size="small"
                      severity="success"
                      :loading="assigningSlotIds.includes(String(row.slotId))"
                      :disabled="!row.selectedTeacherIds.length"
                      @click="showAssignmentPreview(row)"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div v-if="recentPostulationAssignments.length" class="rm-assignment-history">
            <div class="rm-assignment-history__heading">
              <div>
                <strong>Dernières affectations</strong>
                <p>Une affectation erronée peut être annulée : les votes précédents sont alors restaurés.</p>
              </div>
              <Tag :value="`${recentPostulationAssignments.length} opérations`" severity="secondary" />
            </div>
            <div class="rm-assignment-history__list">
              <article v-for="assignment in recentPostulationAssignments" :key="assignment.id" class="rm-assignment-history__item">
                <div>
                  <strong>{{ assignment.module_code }}</strong>
                  <span>{{ assignment.assigned_teacher_labels?.join(', ') || 'Enseignant non renseigné' }}</span>
                  <small>{{ formatAssignmentDate(assignment.created_at) }}</small>
                </div>
                <Tag
                  :value="assignment.status === 'undone' ? 'Annulée' : 'Affectée'"
                  :severity="assignment.status === 'undone' ? 'secondary' : 'success'"
                />
                <Button
                  v-if="assignment.status === 'assigned'"
                  label="Annuler"
                  icon="pi pi-undo"
                  size="small"
                  severity="danger"
                  outlined
                  :loading="undoingAssignmentIds.includes(assignment.id)"
                  @click="undoAssignment(assignment)"
                />
              </article>
            </div>
          </div>
        </section>

        <!-- ═══ MES COURS ═══ -->
        <section class="card-section card-section--accent">
          <div class="card-section__header">
            <div class="card-section__title">
              <i class="pi pi-calendar-plus"></i>
              <h3>Mes cours</h3>
              <Badge v-if="displayedSlots.length > 0" :value="displayedSlots.length" severity="success" />
            </div>
            <div class="card-section__toolbar">
              <Button 
                :label="mySlotsViewAll ? 'Par semaine' : 'Tous les cours'" 
                :icon="mySlotsViewAll ? 'pi pi-calendar' : 'pi pi-list'" 
                :severity="mySlotsViewAll ? 'secondary' : 'primary'" 
                size="small" rounded
                :aria-pressed="mySlotsViewAll"
                @click="toggleMySlotsView"
              />
              <label v-if="!mySlotsViewAll" class="sr-only" for="si-rm-week">Semaine de mes cours</label>
              <Dropdown ariaLabel="Semaine de mes cours"
                v-if="!mySlotsViewAll"
                inputId="si-rm-week"
                v-model="mySlotsWeek"
                :options="mySlotsWeekOptions"
                optionLabel="label"
                optionValue="value"
                placeholder="Semaine"
                @change="loadMySlots"
                style="width: 220px"
              />
              <Button icon="pi pi-refresh" aria-label="Rafraîchir mes cours" text rounded @click="mySlotsViewAll ? loadAllMySlots() : loadMySlots()" :loading="loadingMySlots" v-tooltip.top="'Rafraîchir'" />
              <Button label="Export .ics" icon="pi pi-download" severity="info" size="small" rounded @click="exportMyCoursesICS" :disabled="allMySlots.length === 0" v-tooltip.top="'Télécharger pour Outlook'" />
            </div>
          </div>

          <div class="mb-3 flex gap-2 flex-wrap" v-if="allMySlots.length > 0">
            <Tag :value="`Créneaux annuels: ${allMySlots.length}`" severity="secondary" />
            <Tag :value="`Heures annuelles: ${myAnnualHours}h`" severity="info" />
          </div>

          <div v-if="loadingMySlots" class="text-center py-4">
            <ProgressSpinner style="width: 30px; height: 30px" />
          </div>

          <div v-else-if="displayedSlots.length === 0" class="empty-state-small">
            <i class="pi pi-calendar-times"></i>
            <p>{{ mySlotsViewAll ? 'Aucun cours trouvé' : 'Aucun cours cette semaine' }}</p>
          </div>

          <!-- Vue calendrier (par semaine) -->
          <div v-else-if="!mySlotsViewAll" class="week-calendar">
            <div v-for="col in calendarColumns" :key="col.key" class="week-col">
              <div class="week-col__head">
                <span class="week-col__day">{{ col.label }}</span>
                <span class="week-col__date">{{ col.date }}</span>
              </div>
              <div class="week-col__body">
                <div v-if="col.slots.length === 0" class="week-col__empty">—</div>
                <div v-for="slot in col.slots" :key="slot.id" class="cal-card" :style="{ borderLeftColor: getSlotModuleColor(slot.module_code) }">
                  <div class="cal-card__time">{{ slot.start_time }} – {{ slot.end_time }}</div>
                  <div class="cal-card__module">{{ getSlotModuleLabel(slot.module_code) }}</div>
                  <div v-if="slot.course_title" class="cal-card__course">{{ slot.course_title }}</div>
                  <div v-if="slot.activity" class="cal-card__activity">{{ slot.activity }}</div>
                  <div class="cal-card__footer">
                    <Tag :value="slot.class_code?.toUpperCase()" :style="getClassTagStyle(slot.class_code)" />
                    <Tag v-if="slot.room" :value="slot.room" severity="success" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Vue liste (tous les cours) -->
          <div v-else class="courses-timeline">
            <div v-for="group in displayedSlotsByDay" :key="group.key" class="day-block">
              <div class="day-block__header">
                <Tag v-if="group.weekLabel" :value="group.weekLabel" severity="info" />
                <span class="day-block__name">{{ group.label }}</span>
                <span class="day-block__date">{{ group.date }}</span>
                <Badge :value="group.slots.length" severity="secondary" class="ml-auto" />
              </div>
              <div class="day-block__slots">
                <div v-for="slot in group.slots" :key="slot.id" class="slot-row">
                  <div class="slot-row__time">
                    <strong>{{ slot.start_time }}</strong>
                    <span>{{ slot.end_time }}</span>
                  </div>
                  <div class="slot-row__bar" :style="{ background: getSlotModuleColor(slot.module_code) }"></div>
                  <div class="slot-row__content">
                    <strong>{{ getSlotModuleLabel(slot.module_code) }}</strong>
                    <span v-if="slot.course_title" class="slot-row__course">{{ slot.course_title }}</span>
                    <span v-if="slot.activity" class="slot-row__activity">{{ slot.activity }}</span>
                  </div>
                  <div class="slot-row__tags">
                    <Tag :value="slot.class_code?.toUpperCase()" :style="getClassTagStyle(slot.class_code)" />
                    <Tag v-if="slot.room" :value="slot.room" severity="success" />
                    <Tag v-else value="—" severity="warning" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- ═══ QUALITÉ DES DONNÉES ═══ -->
        <section v-if="dataQualityLoading || dataQualitySummary" class="card-section card-section--data-quality">
          <div class="card-section__header">
            <div class="card-section__title">
              <i class="pi pi-shield"></i>
              <h3>Qualité des données planning</h3>
            </div>
            <div class="card-section__toolbar">
              <Tag v-if="dataQualitySummary" :value="dataQualitySummary.qualityScore == null ? 'Qualité: —' : `Qualité: ${dataQualitySummary.qualityScore}%`" :severity="dataQualitySummary.qualityScore == null ? 'secondary' : dataQualitySummary.qualityScore === 100 ? 'success' : dataQualitySummary.qualityScore >= 90 ? 'warning' : 'danger'" />
              <Tag v-if="dataQuality?.fetchedSlots != null" :value="`Créneaux scannés: ${dataQuality?.fetchedSlots}`" severity="info" />
              <small v-if="dataQualitySummary" class="dq-timestamp">Maj {{ formattedDataQualityTimestamp }}</small>
              <Button icon="pi pi-refresh" aria-label="Relancer l'analyse de qualité" text rounded size="small" @click="loadDataQuality" :loading="dataQualityLoading" v-tooltip.top="'Relancer l\'analyse'" />
            </div>
          </div>

          <div v-if="dataQualityLoading" class="dq-loading">
            <ProgressSpinner style="width: 32px; height: 32px" strokeWidth="6" />
            <span>Analyse des créneaux en cours…</span>
          </div>

          <template v-else>
            <div v-if="dataQualityIssueCards.length > 0" class="dq-issues">
              <div
                v-for="issue in dataQualityIssueCards"
                :key="issue.id"
                class="dq-issue"
                :class="`dq-issue--${issue.severity}`"
              >
                <div class="dq-issue__icon">
                  <i :class="issue.icon"></i>
                </div>
                <div class="dq-issue__body">
                  <strong>{{ issue.title }}</strong>
                  <small>{{ issue.message }}</small>
                </div>
                <Tag :value="issue.count" :severity="issue.tagSeverity" />
              </div>
            </div>

            <div v-else-if="dataQualitySummary?.totalSlots === 0" class="empty-state-small">
              <i class="pi pi-info-circle"></i>
              <p>Aucun créneau de vos modules à analyser pour l’année académique active.</p>
            </div>

            <div v-else class="empty-state-small">
              <i class="pi pi-check-circle"></i>
              <p>Les créneaux de vos modules sont complets. Aucun blocage détecté.</p>
            </div>

            <div class="dq-actions">
              <Button label="Voir diagnostics Workload" icon="pi pi-external-link" size="small" text @click="openWorkloadDiagnostics" />
              <Button label="Ouvrir le planning hebdo" icon="pi pi-calendar" size="small" outlined text severity="secondary" @click="$router.push('/admin/planning/weekly')" />
            </div>
          </template>
        </section>

        <!-- ═══ ACTIONS RAPIDES ═══ -->
        <section class="card-section">
          <div class="card-section__header">
            <div class="card-section__title">
              <i class="pi pi-bolt"></i>
              <h3>Actions Rapides</h3>
            </div>
          </div>
          <div class="quick-grid">
            <RouterLink class="quick-tile" to="/admin/teachers-assignment">
              <div class="quick-tile__icon" style="background: #3b82f6;"><i class="pi pi-users"></i></div>
              <span class="quick-tile__label">Attribution Enseignants</span>
            </RouterLink>
            <RouterLink class="quick-tile" to="/admin/planning/weekly">
              <div class="quick-tile__icon" style="background: #8b5cf6;"><i class="pi pi-calendar"></i></div>
              <span class="quick-tile__label">Planning Hebdomadaire</span>
            </RouterLink>
            <RouterLink class="quick-tile" to="/admin/modules">
              <div class="quick-tile__icon" style="background: #10b981;"><i class="pi pi-book"></i></div>
              <span class="quick-tile__label">Gestion Modules</span>
            </RouterLink>
            <RouterLink class="quick-tile" to="/admin/planning">
              <div class="quick-tile__icon" style="background: #f59e0b;"><i class="pi pi-th-large"></i></div>
              <span class="quick-tile__label">Structure Minibrique</span>
            </RouterLink>
          </div>
        </section>

        <!-- ═══ RESPONSABLES DE MODULES ═══ -->
        <section class="card-section">
            <div class="card-section__header">
              <div class="card-section__title">
                <i class="pi pi-star"></i>
                <h3>Responsables de Modules</h3>
                <Badge :value="responsablesCount" severity="success" />
              </div>
            </div>
            <div class="responsables-grid">
              <div v-for="(modules, responsable) in modulesByResponsable" :key="responsable" class="responsable-card">
                <div class="responsable-card__header">
                  <i class="pi pi-user"></i>
                  <strong>{{ responsable }}</strong>
                  <Badge :value="modules.length" severity="info" class="ml-auto" />
                </div>
                <div class="responsable-card__modules">
                  <div v-for="module in modules" :key="module.id" class="mini-module">
                    <span class="mini-module__num">{{ module.number }}</span>
                    <span class="mini-module__title">{{ module.title }}</span>
                  </div>
                </div>
              </div>
            </div>
        </section>

        <!-- ═══ DEUX COLONNES : Planning + Alertes ═══ -->
        <div class="two-col">
          <!-- Vue globale Planning -->
          <section class="card-section">
            <div class="card-section__header">
              <div class="card-section__title">
                <i class="pi pi-calendar"></i>
                <h3>Vue globale du Planning</h3>
              </div>
              <Button icon="pi pi-refresh" aria-label="Rafraîchir l'aperçu du planning" text rounded @click="loadPlanningOverview" :loading="loadingPlanning" />
            </div>
            <div class="planning-circles">
              <div class="plan-circle">
                <div class="plan-circle__ring" :class="planningStats.validatedPercent >= 80 ? 'ring--green' : planningStats.validatedPercent >= 50 ? 'ring--amber' : 'ring--red'">
                  {{ planningStats.validatedPercent }}%
                </div>
                <span>Validés</span>
              </div>
              <div class="plan-circle">
                <div class="plan-circle__ring ring--blue">{{ planningStats.pendingCount }}</div>
                <span>En attente</span>
              </div>
              <div class="plan-circle">
                <div class="plan-circle__ring" :class="planningStats.conflictsCount > 0 ? 'ring--red' : 'ring--green'">{{ planningStats.conflictsCount }}</div>
                <span>Conflits</span>
              </div>
              <div class="plan-circle">
                <div class="plan-circle__ring" :class="planningStats.hoursDiff === 0 ? 'ring--green' : planningStats.hoursDiff > 0 ? 'ring--blue' : 'ring--amber'">
                  {{ planningStats.hoursDiff >= 0 ? '+' : '' }}{{ planningStats.hoursDiff }}h
                </div>
                <span>Écart</span>
              </div>
            </div>
            <div v-if="modulesWithIssues.length > 0" class="issues-list">
              <div v-for="issue in modulesWithIssues.slice(0, 5)" :key="issue.moduleId" class="issue-row">
                <Tag :value="issue.type" :severity="issue.severity" />
                <span>{{ issue.moduleName }}</span>
                <span class="issue-row__detail">{{ issue.details }}</span>
                <Button icon="pi pi-arrow-right" :aria-label="`Ouvrir le module ${issue.moduleName}`" text size="small" @click="goToModule(issue.moduleId)" />
              </div>
            </div>
            <div v-else class="text-center py-3" style="color: var(--text-color-secondary);">
              <i class="pi pi-check-circle" style="color: #10b981; margin-right: 0.5rem;"></i>
              Tous les plannings sont en ordre
            </div>
          </section>

          <!-- Alertes et Notifications -->
          <section class="card-section">
            <div class="card-section__header">
              <div class="card-section__title">
                <i class="pi pi-bell"></i>
                <h3>Alertes & Notifications</h3>
              </div>
            </div>
            <div class="alerts-stack">
              <div v-if="alerts.length > 0">
                <div v-for="alert in alerts" :key="alert.id" class="alert-card" :class="'alert-card--' + alert.type">
                  <i :class="alert.icon" class="alert-card__icon"></i>
                  <div class="alert-card__body">
                    <strong>{{ alert.title }}</strong>
                    <span>{{ alert.message }}</span>
                  </div>
                  <Button icon="pi pi-times" :aria-label="`Fermer l'alerte ${alert.title}`" text rounded size="small" @click="dismissAlert(alert)" />
                </div>
              </div>
              <div v-else class="no-alerts-banner">
                <i class="pi pi-check-circle"></i>
                <span>Aucune alerte en cours</span>
              </div>
            </div>
          </section>
        </div>

      </div>
    </div>

    <Dialog v-model:visible="previewDialogVisible" header="Prévisualisation de la charge" :modal="true" :style="{ width: '90vw', maxWidth: '600px' }">
      <div v-if="previewRow" class="preview-dialog">
        <div class="mb-4">
          <h4 class="my-2">{{ previewRow.courseTitle }}</h4>
          <p class="text-500 text-sm">S{{ previewRow.weekNumber }} • {{ previewRow.dayLabel }} • {{ previewRow.timeRange }}</p>
        </div>
        <DataTable :value="previewAssignments" size="small" stripedRows>
          <Column field="teacherName" header="Enseignant" />
          <Column field="currentWeighted" header="Charge actuelle" style="width: 120px">
            <template #body="{ data }">
              <span :class="{ 'text-red-600': data.currentWeighted > 100 }">
                {{ data.currentWeighted.toFixed(1) }}%
              </span>
            </template>
          </Column>
          <Column field="addedPeriods" header="Ajout" style="width: 100px">
            <template #body="{ data }">
              <strong>+{{ data.addedPeriods.toFixed(1) }}p</strong>
            </template>
          </Column>
          <Column field="newWeighted" header="Nouveau total" style="width: 140px">
            <template #body="{ data }">
              <strong :class="{ 'text-red-600': data.isOverloaded }">{{ data.newWeighted.toFixed(1) }}%</strong>
            </template>
          </Column>
          <Column header="Statut" style="width: 120px">
            <template #body="{ data }">
              <Tag v-if="data.isOverloaded" value="Surcharge" severity="danger" />
              <Tag v-else value="OK" severity="success" />
            </template>
          </Column>
        </DataTable>
        <div v-if="previewAssignments.some(a => a.isOverloaded)" class="mt-4 p-3 bg-red-50 border border-red-200 border-round">
          <i class="pi pi-info-circle text-red-600 mr-2"></i>
          <span class="text-sm">{{ previewAssignments.filter(a => a.isOverloaded).length }} enseignant(s) dépasseront 100% de charge, mais l'affectation est possible.</span>
        </div>
        <div class="mt-4 flex gap-2 justify-content-end">
          <Button label="Annuler" severity="secondary" @click="previewDialogVisible = false" />
          <Button label="Confirmer l'assignation" severity="success" @click="confirmAssignment" />
        </div>
      </div>
    </Dialog>

    <Toast />
  </AdminLayout>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { useToast } from 'primevue/usetoast';
import Toast from 'primevue/toast';
import { useAuthStore } from '@/stores/authStore';
import AdminLayout from '@/components/admin/layouts/AdminLayout.vue';
import PageHeader from '@/components/admin/common/PageHeader.vue';
import Button from 'primevue/button';
import ProgressSpinner from 'primevue/progressspinner';
import Badge from 'primevue/badge';
import Tag from 'primevue/tag';
import Dropdown from 'primevue/dropdown';
import MultiSelect from 'primevue/multiselect';
import Dialog from 'primevue/dialog';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import planningService from '@/service/planningService';
import academicYearService from '@/service/academicYearService';
import { getMyModules, getModulesTeachers, calculateStats } from '@/service/rmDashboardService';
import { analyzePlanningDataQuality, buildDataQualityAlerts } from '@/service/dataQualityService';
import { buildPostulationRows, fetchPlanningSlotsPaginated } from '@/service/siPostulationService';
import {
  assignPostulationTeachers as assignPostulationTeachersSecurely,
  getRecentPostulationAssignments,
  undoPostulationAssignment
} from '@/service/siPostulationAssignmentService';
import workloadService, { calculateAssignmentPreview } from '@/service/workloadService';
import { calculatePlanningHours, countPlanningTeacherConflicts, filterPlanningSlotsByModules } from '@/service/siDashboardAggregationService';
import { useModules } from '@/composables/useModules';
import { supabase } from '@/supabase';

const router = useRouter();
const authStore = useAuthStore();
const toast = useToast();

const AUTO_REFRESH_MS = 120000;
let refreshIntervalId = null;
const SLOT_VOTES_TABLE = 'planning_slot_votes';

// Loading
const loading = ref(true);
const refreshInProgress = ref(false);

// Stats
const modulesCount = ref(0);
const totalHours = ref(0);

// Stats modules détaillées
const activeModulesCount = ref(0);
const draftModulesCount = ref(0);
const archivedModulesCount = ref(0);

// Alertes dynamiques (calculées à partir des données)
const alerts = ref([]);
const dataQuality = ref(null);
const dataQualityLoading = ref(false);

// Planning overview
const loadingPlanning = ref(false);
const planningStats = ref({
  validatedPercent: 0,
  pendingCount: 0,
  conflictsCount: 0,
  hoursDiff: 0
});
const modulesWithIssues = ref([]);

// Stats avancées
const modulesWithoutTeachers = ref([]);
const hoursAssigned = ref(0);
const hoursPlanned = ref(0);
const completionPercent = ref(0);

const loadingPostulations = ref(false);
const postulationRows = ref([]);
const assigningSlotIds = ref([]);
const recentPostulationAssignments = ref([]);
const undoingAssignmentIds = ref([]);
const previewDialogVisible = ref(false);
const previewRow = ref(null);
const previewAssignments = ref([]);

// Mes cours (section planning enseignant)
const loadingMySlots = ref(false);
const mySlots = ref([]);
const allMySlots = ref([]);
const mySlotsWeek = ref(null);
const mySlotsViewAll = ref(false);
const userDisplayName = ref('');
const userNameVariants = ref([]);
const courseModulesMap = ref([]);
const academicStartYear = ref(null);
const activeAcademicYearId = ref(null);
const activeYearClassCodes = ref(null);
const planningSlotsSnapshot = ref([]);
const teacherWorkloadMap = ref(new Map());

function normalizeClassCode(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

function getClassCodeAliases(value) {
  const raw = normalizeClassCode(value);
  if (!raw) return [];

  const aliases = new Set([raw]);
  const normalized = raw.replace(/_/g, '-');
  aliases.add(normalized);

  const bacMatch = normalized.match(/^BAC(\d{2})(-.+)?$/);
  if (bacMatch) aliases.add(`B${bacMatch[1]}${bacMatch[2] || ''}`);

  const bMatch = normalized.match(/^B(\d{2})(-.+)?$/);
  if (bMatch) aliases.add(`BAC${bMatch[1]}${bMatch[2] || ''}`);

  return Array.from(aliases);
}

const isoWeeksInYear = (year) => {
  const jan1 = new Date(year, 0, 1)
  const dec31 = new Date(year, 11, 31)
  return (jan1.getDay() === 4 || dec31.getDay() === 4) ? 53 : 52
}

const mySlotsWeekOptions = computed(() => {
  const weeks = []
  const now = new Date()
  const currentMonth = now.getMonth() + 1
  const aYear = academicStartYear.value || (currentMonth >= 8 ? now.getFullYear() : now.getFullYear() - 1)
  const maxAutumnWeek = isoWeeksInYear(aYear)
  for (let w = 38; w <= maxAutumnWeek; w++) weeks.push({ label: `Semaine ${w} (Automne)`, value: w })
  for (let w = 1; w <= 7; w++) weeks.push({ label: `Semaine ${w} (Automne)`, value: w })
  for (let w = 8; w <= 37; w++) weeks.push({ label: `Semaine ${w} (Printemps)`, value: w })
  return weeks
})

const displayedSlots = computed(() => mySlotsViewAll.value ? allMySlots.value : mySlots.value)

const mySlotsByDay = computed(() => {
  const dayLabels = { lundi: 'Lundi', mardi: 'Mardi', mercredi: 'Mercredi', jeudi: 'Jeudi', vendredi: 'Vendredi', distance: 'Distance' }
  const dayOrder = { lundi: 0, mardi: 1, mercredi: 2, jeudi: 3, vendredi: 4, distance: 5 }
  const groups = {}
  mySlots.value.forEach(slot => {
    const day = slot.day || 'inconnu'
    if (!groups[day]) {
      groups[day] = { day, key: day, label: dayLabels[day] || day, date: slot.date || '', slots: [] }
    }
    groups[day].slots.push(slot)
  })
  return Object.values(groups)
    .sort((a, b) => (dayOrder[a.day] ?? 99) - (dayOrder[b.day] ?? 99))
    .map(g => { g.slots.sort((a, b) => (a.start_time || '').localeCompare(b.start_time || '')); return g })
})

const allMySlotsByWeekDay = computed(() => {
  const dayLabels = { lundi: 'Lundi', mardi: 'Mardi', mercredi: 'Mercredi', jeudi: 'Jeudi', vendredi: 'Vendredi', distance: 'Distance' }
  const dayOrder = { lundi: 0, mardi: 1, mercredi: 2, jeudi: 3, vendredi: 4, distance: 5 }
  const groups = {}
  allMySlots.value.forEach(slot => {
    const wk = slot.week_number || 0
    const day = slot.day || 'inconnu'
    const key = `${wk}-${day}`
    if (!groups[key]) {
      groups[key] = { key, day, week: wk, weekLabel: `S${wk}`, label: dayLabels[day] || day, date: slot.date || '', slots: [] }
    }
    groups[key].slots.push(slot)
  })
  // Trier par semaine académique (S38+ d'abord, puis S1-S37), puis par jour
  const weekSort = (w) => w >= 38 ? w - 38 : w + 53
  return Object.values(groups)
    .sort((a, b) => weekSort(a.week) - weekSort(b.week) || (dayOrder[a.day] ?? 99) - (dayOrder[b.day] ?? 99))
    .map(g => { g.slots.sort((a, b) => (a.start_time || '').localeCompare(b.start_time || '')); return g })
})

const displayedSlotsByDay = computed(() => mySlotsViewAll.value ? allMySlotsByWeekDay.value : mySlotsByDay.value)

const myAnnualHours = computed(() => {
  const total = allMySlots.value.reduce((sum, slot) => sum + computeSlotHours(slot.start_time, slot.end_time), 0)
  return Math.round(total * 10) / 10
})

const calendarDays = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi']
const calendarDayLabels = { lundi: 'Lundi', mardi: 'Mardi', mercredi: 'Mercredi', jeudi: 'Jeudi', vendredi: 'Vendredi' }

const calendarColumns = computed(() => {
  const source = displayedSlots.value
  const byDay = {}
  calendarDays.forEach(d => { byDay[d] = [] })
  source.forEach(slot => {
    const day = slot.day || 'inconnu'
    if (byDay[day]) byDay[day].push(slot)
  })
  // Calculer les dates pour chaque jour de la semaine sélectionnée
  const weekDates = {}
  if (mySlotsWeek.value) {
    calendarDays.forEach((d, i) => {
      weekDates[d] = planningService.getDateForWeekAndDay(mySlotsWeek.value, i, academicStartYear.value)
    })
  }
  return calendarDays.map(d => ({
    key: d,
    label: calendarDayLabels[d],
    date: byDay[d][0]?.date || weekDates[d] || '',
    slots: byDay[d].sort((a, b) => (a.start_time || '').localeCompare(b.start_time || ''))
  }))
})

function toggleMySlotsView() {
  mySlotsViewAll.value = !mySlotsViewAll.value
  if (mySlotsViewAll.value && allMySlots.value.length === 0) {
    loadAllMySlots()
  }
}

const classColors = {
  'BAC25': { bg: '#2563EB', text: '#fff' },
  'BAC24': { bg: '#7C3AED', text: '#fff' },
  'BAC23': { bg: '#059669', text: '#fff' },
  'BAC25-EE': { bg: '#0891B2', text: '#fff' },
  'BAC24-EE': { bg: '#9333EA', text: '#fff' },
  'BAC23-EE': { bg: '#10B981', text: '#fff' },
  'BAC25-PA': { bg: '#D97706', text: '#fff' },
  'BAC24-PA': { bg: '#BE185D', text: '#fff' },
}
const defaultClassColors = ['#E67E22', '#E74C3C', '#1ABC9C', '#3498DB', '#9B59B6', '#F39C12', '#2ECC71']

function getClassTagStyle(classCode) {
  const code = classCode?.toUpperCase()
  const preset = classColors[code]
  if (preset) return { background: preset.bg, color: preset.text, border: 'none' }
  let hash = 0
  for (let i = 0; i < (code || '').length; i++) hash = code.charCodeAt(i) + ((hash << 5) - hash)
  const color = defaultClassColors[Math.abs(hash) % defaultClassColors.length]
  return { background: color, color: '#fff', border: 'none' }
}

function getSlotModuleColor(code) {
  const mod = courseModulesMap.value.find(m => m.code === code)
  return mod?.color || '#94a3b8'
}

function getSlotModuleLabel(code) {
  const mod = courseModulesMap.value.find(m => m.code === code)
  return mod?.label || mod?.title || code || '—'
}

function buildTeacherDisplayName(profileRow, userProfileRow) {
  const fromProfiles = profileRow?.display_name || `${profileRow?.forname || ''} ${profileRow?.family_name || ''}`.trim();
  if (fromProfiles) return fromProfiles;

  const fromUserProfiles = userProfileRow?.display_name || `${userProfileRow?.forname || ''} ${userProfileRow?.family_name || ''}`.trim();
  if (fromUserProfiles) return fromUserProfiles;

  return profileRow?.email || userProfileRow?.email || 'Enseignant';
}

function isMissingTableError(error) {
  const text = String([error?.message, error?.details, error?.hint].filter(Boolean).join(' ')).toLowerCase();
  return Number(error?.status || 0) === 404 || text.includes('not found') || text.includes('could not find the table');
}

function formatAssignmentDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Date inconnue'
  return date.toLocaleString('fr-CH', { dateStyle: 'short', timeStyle: 'short' })
}

async function loadRecentAssignments() {
  const moduleCodes = myModules.value.map(module => module?.code).filter(Boolean)
  if (!moduleCodes.length) {
    recentPostulationAssignments.value = []
    return
  }

  try {
    recentPostulationAssignments.value = await getRecentPostulationAssignments(moduleCodes)
  } catch (error) {
    if (isMissingTableError(error)) {
      recentPostulationAssignments.value = []
      return
    }
    console.warn('⚠️ [DashboardRM] Historique des affectations indisponible:', error)
  }
}

async function loadRmPostulationVotes() {
  if (!myModules.value.length) {
    postulationRows.value = [];
    return;
  }

  loadingPostulations.value = true;

  try {
    const moduleCodes = Array.from(new Set(myModules.value.map(m => String(m.code || '').trim()).filter(Boolean)));
    if (!moduleCodes.length) {
      postulationRows.value = [];
      return;
    }

    const slotsData = filterPlanningSlotsByModules(planningSlotsSnapshot.value, moduleCodes);
    const coursesResult = await supabase.from('courses').select('id,name,module_id');

    if (coursesResult.error) throw coursesResult.error;

    const postulationSlots = buildPostulationRows({
      slots: slotsData,
      modules: myModules.value,
      courses: coursesResult.data || []
    });

    if (!postulationSlots.length) {
      postulationRows.value = [];
      return;
    }

    const slotIds = postulationSlots.map(slot => String(slot.slotId));

    const { data: votesData, error: votesError } = await supabase
      .from(SLOT_VOTES_TABLE)
      .select('slot_id, teacher_id')
      .in('slot_id', slotIds);

    if (votesError) {
      if (isMissingTableError(votesError)) {
        toast.add({ severity: 'warn', summary: 'Votes indisponibles', detail: 'Table planning_slot_votes inaccessible.', life: 3500 });
        postulationRows.value = [];
        return;
      }
      throw votesError;
    }

    const votes = votesData || [];
    const teacherIds = Array.from(new Set(votes.map(v => String(v.teacher_id || '')).filter(Boolean)));

    const [profilesResult, userProfilesByProfileIdResult, userProfilesByUserIdResult] = await Promise.all([
      teacherIds.length
        ? supabase.from('profiles').select('id,display_name,forname,family_name,email').in('id', teacherIds)
        : Promise.resolve({ data: [], error: null }),
      teacherIds.length
        ? supabase.from('user_profiles').select('profile_id,display_name,forname,family_name,email').in('profile_id', teacherIds)
        : Promise.resolve({ data: [], error: null }),
      teacherIds.length
        ? supabase.from('user_profiles').select('user_id,display_name,forname,family_name,email').in('user_id', teacherIds)
        : Promise.resolve({ data: [], error: null })
    ]);

    if (profilesResult.error) {
      console.warn('⚠️ [DashboardRM] Chargement profiles votants impossible:', profilesResult.error);
    }
    if (userProfilesByProfileIdResult.error) {
      console.warn('⚠️ [DashboardRM] Chargement user_profiles (profile_id) votants impossible:', userProfilesByProfileIdResult.error);
    }
    if (userProfilesByUserIdResult.error) {
      console.warn('⚠️ [DashboardRM] Chargement user_profiles (user_id) votants impossible:', userProfilesByUserIdResult.error);
    }

    const profileById = new Map((profilesResult.data || []).map(p => [String(p.id), p]));
    const userProfileById = new Map();
    (userProfilesByProfileIdResult.data || []).forEach(p => {
      const key = String(p.profile_id || '');
      if (!key) return;
      userProfileById.set(key, p);
    });
    (userProfilesByUserIdResult.data || []).forEach(p => {
      const key = String(p.user_id || '');
      if (!key || userProfileById.has(key)) return;
      userProfileById.set(key, p);
    });
    const votesBySlot = new Map();

    for (const vote of votes) {
      const slotId = String(vote.slot_id || '');
      const teacherId = String(vote.teacher_id || '');
      if (!slotId || !teacherId) continue;

      if (!votesBySlot.has(slotId)) votesBySlot.set(slotId, []);

      const profileRow = profileById.get(teacherId);
      const userProfileRow = userProfileById.get(teacherId);

      votesBySlot.get(slotId).push({
        id: teacherId,
        name: buildTeacherDisplayName(profileRow, userProfileRow),
        email: profileRow?.email || userProfileRow?.email || ''
      });
    }

    postulationRows.value = postulationSlots.map(slot => {
      const slotVoters = votesBySlot.get(String(slot.slotId)) || [];
      return {
        ...slot,
        voters: slotVoters,
        voterOptions: slotVoters.map(v => ({ label: `${v.name}${v.email ? ` (${v.email})` : ''}`, value: v.id })),
        selectedTeacherIds: []
      };
    });
  } catch (error) {
    console.error('❌ [DashboardRM] Erreur chargement postulations RM:', error);
    toast.add({ severity: 'error', summary: 'Erreur', detail: 'Impossible de charger les votes de postulation.', life: 3500 });
    postulationRows.value = [];
  } finally {
    loadingPostulations.value = false;
  }
}

async function refreshPlanningSnapshot() {
  if (!(activeYearClassCodes.value instanceof Set) || activeYearClassCodes.value.size === 0) {
    planningSlotsSnapshot.value = [];
    return planningSlotsSnapshot.value;
  }

  planningSlotsSnapshot.value = await fetchPlanningSlotsPaginated({
    classCodes: activeYearClassCodes.value,
    force: true
  });
  return planningSlotsSnapshot.value;
}

async function refreshRmPostulationVotes() {
  loadingPostulations.value = true;
  try {
    await refreshPlanningSnapshot();
    await loadRmPostulationVotes();
    await loadRecentAssignments();
  } catch (error) {
    console.error('❌ [DashboardRM] Erreur rafraîchissement postulations RM:', error);
    toast.add({ severity: 'error', summary: 'Erreur', detail: 'Impossible de rafraîchir les postulations.', life: 3500 });
  } finally {
    loadingPostulations.value = false;
  }
}

async function showAssignmentPreview(row) {
  const selectedIds = Array.isArray(row?.selectedTeacherIds) ? row.selectedTeacherIds.map(String) : [];
  if (!selectedIds.length) {
    toast.add({ severity: 'warn', summary: 'Sélection requise', detail: 'Choisissez au least un enseignant votant.', life: 3000 });
    return;
  }

  if (!activeAcademicYearId.value) return;

  try {
    const workloadData = await workloadService.computeWorkload('all', activeAcademicYearId.value);
    const workloadMap = new Map();
    if (workloadData?.teachers) {
      workloadData.teachers.forEach(t => {
        workloadMap.set(String(t.teacher.id), { 
          id: t.teacher.id, 
          name: t.teacher.name, 
          currentWeighted: t.totalWeightedPeriods 
        });
      });
    }

    const slotData = { 
      startTime: row.startTime, 
      endTime: row.endTime, 
      activity_type: row.activity 
    };

    const preview = calculateAssignmentPreview(slotData, selectedIds, workloadMap);
    previewAssignments.value = preview;
    previewRow.value = row;
    previewDialogVisible.value = true;
  } catch (error) {
    console.error('❌ Erreur calcul prévis:', error);
    toast.add({ severity: 'error', summary: 'Erreur', detail: 'Impossible de calculer le prévis de charge.', life: 3500 });
  }
}

async function confirmAssignment() {
  if (!previewRow.value) return;
  const row = previewRow.value;
  const selectedIds = Array.isArray(row?.selectedTeacherIds) ? row.selectedTeacherIds.map(String) : [];
  const slotKey = String(row.slotId);
  assigningSlotIds.value = [...assigningSlotIds.value, slotKey];
  previewDialogVisible.value = false;

  try {
    const assignment = await assignPostulationTeachersSecurely(row.slotId, selectedIds);
    const selectedTeachers = (row?.voters || []).filter(v => selectedIds.includes(String(v.id)));
    const teacherNames = selectedTeachers.map(v => v.name).filter(Boolean);
    const teacherLabels = Array.isArray(assignment?.teacher_labels) ? assignment.teacher_labels : teacherNames;

    toast.add({
      severity: 'success',
      summary: 'Assignation enregistrée',
      detail: `${teacherNames.join(', ')} assigné(s) au créneau du module ${row.moduleNumber}.`,
      life: 3500
    });

    postulationRows.value = postulationRows.value.filter(item => String(item.slotId) !== slotKey);
    planningSlotsSnapshot.value = planningSlotsSnapshot.value.map(slot =>
      String(slot?.id) === slotKey ? { ...slot, teachers: teacherLabels } : slot
    );
    await loadRecentAssignments();
    loadMySlots();
    loadAllMySlots();
    loadDataQuality();
  } catch (error) {
    console.error('❌ [DashboardRM] Erreur assignation postulation:', error);
    toast.add({ severity: 'error', summary: 'Erreur', detail: 'Impossible d\'assigner ce créneau.', life: 3500 });
  } finally {
    assigningSlotIds.value = assigningSlotIds.value.filter(id => id !== slotKey);
  }
}

async function undoAssignment(assignment) {
  const assignmentId = String(assignment?.id || '')
  if (!assignmentId) return

  undoingAssignmentIds.value = [...undoingAssignmentIds.value, assignmentId]
  try {
    const result = await undoPostulationAssignment(assignmentId)
    toast.add({
      severity: 'success',
      summary: 'Affectation annulée',
      detail: `${Number(result?.restored_voter_count || 0)} vote(s) restauré(s).`,
      life: 3500
    })
    await refreshPlanningSnapshot()
    await Promise.all([loadRmPostulationVotes(), loadRecentAssignments()])
    loadMySlots()
    loadAllMySlots()
    loadDataQuality()
  } catch (error) {
    console.error('❌ [DashboardRM] Erreur annulation affectation:', error)
    toast.add({ severity: 'error', summary: 'Erreur', detail: "Impossible d’annuler cette affectation.", life: 3500 })
  } finally {
    undoingAssignmentIds.value = undoingAssignmentIds.value.filter(id => id !== assignmentId)
  }
}

// Modules dont l'utilisateur est responsable (chargés depuis le service)
const myModules = ref([]);

// Enseignants de mes modules
const myTeachers = ref([]);

// Modules Supabase
const { modules: supabaseModules, loadModules } = useModules();

// Responsables de modules
const modulesByResponsable = computed(() => {
  const byResponsable = {};
  
  supabaseModules.value.forEach(module => {
    const responsable = module.responsable || 'Non assigné';

    if (!byResponsable[responsable]) {
      byResponsable[responsable] = [];
    }

    byResponsable[responsable].push({
      id: module.id,
      title: module.title,
      number: module.number,
      year: module.year,
      credits: module.credits
    });
  });
  
  // Trier les modules par numéro pour chaque responsable
  Object.keys(byResponsable).forEach(resp => {
    byResponsable[resp].sort((a, b) => {
      if (a.number && b.number) {
        return a.number.localeCompare(b.number, undefined, { numeric: true });
      }
      return a.title.localeCompare(b.title);
    });
  });
  
  return byResponsable;
});

const responsablesCount = computed(() => {
  return Object.keys(modulesByResponsable.value).filter(r => r !== 'Non assigné').length;
});

const dataQualitySummary = computed(() => dataQuality.value?.summary || null);

const dataQualityIssueCards = computed(() => {
  const summary = dataQualitySummary.value;
  if (!summary) return [];

  const items = [];

  if ((summary.missingCourseLink || 0) > 0) {
    items.push({
      id: 'missingCourseLink',
      title: 'Créneaux sans course_id',
      message: 'Reliez chaque créneau au cours officiel pour fiabiliser les charges.',
      count: summary.missingCourseLink,
      severity: 'danger',
      tagSeverity: 'danger',
      icon: 'pi pi-link-slash'
    });
  }

  const teacherIssues = summary.teacherIssueSlots ?? summary.noValidTeacher ?? 0;
  if (teacherIssues > 0) {
    items.push({
      id: 'missingTeachers',
      title: 'Enseignants manquants',
      message: 'Ajoutez les enseignants aux créneaux concernés.',
      count: teacherIssues,
      severity: teacherIssues > 10 ? 'danger' : 'warning',
      tagSeverity: teacherIssues > 10 ? 'danger' : 'warning',
      icon: 'pi pi-user-minus'
    });
  }

  if ((summary.missingActivity || 0) > 0) {
    items.push({
      id: 'missingActivity',
      title: 'Activités non définies',
      message: 'Renseignez le type d’activité pour clarifier le planning.',
      count: summary.missingActivity,
      severity: 'warning',
      tagSeverity: 'warning',
      icon: 'pi pi-briefcase'
    });
  }

  if ((summary.missingRoom || 0) > 0) {
    items.push({
      id: 'missingRoom',
      title: 'Salles manquantes',
      message: 'Assignez une salle pour sécuriser la logistique.',
      count: summary.missingRoom,
      severity: 'info',
      tagSeverity: 'info',
      icon: 'pi pi-building'
    });
  }

  const timeIssues = (summary.missingTime || 0) + (summary.invalidTime || 0);
  if (timeIssues > 0) {
    items.push({
      id: 'invalidTime',
      title: 'Horaires invalides',
      message: 'Corrigez les heures de début et fin pour éviter les incohérences.',
      count: timeIssues,
      severity: 'danger',
      tagSeverity: 'danger',
      icon: 'pi pi-clock'
    });
  }

  return items;
});

const dataQualityAlertItems = computed(() => buildDataQualityAlerts(dataQualitySummary.value || {}));

const formattedDataQualityTimestamp = computed(() => {
  if (!dataQuality.value?.generatedAt) return '—';
  const date = new Date(dataQuality.value.generatedAt);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('fr-CH', { hour12: false });
});

/**
 * Charge les données RM depuis Supabase
 */
async function loadRMData() {
  loading.value = true;
  
  try {
    const userId = authStore.user?.id || authStore.user?.uid;
    const userEmail = authStore.user?.email;
    
    if (!userId) {
      console.warn('⚠️ Aucun utilisateur connecté');
      loading.value = false;
      return;
    }
    
    console.log('🔄 Chargement données RM pour:', userEmail);
    
    // 1. Charger les données indépendantes en parallèle.
    await Promise.all([
      loadModules(),
      loadUserProfile(),
      planningService.getAllCourseModules().then(modules => {
        courseModulesMap.value = modules;
      })
    ]);

    // 2. Charger MES modules (dont je suis responsable).
    myModules.value = await getMyModules(userId, userEmail);
    console.log('📚 Mes modules:', myModules.value.length);

    // 3. Résoudre l'année académique active avant toute lecture du planning.
    try {
      const activeYear = await academicYearService.getActiveAcademicYear();
      if (activeYear) {
        activeAcademicYearId.value = activeYear.id || null;
        if (activeYear.name) {
          const match = activeYear.name.match(/(\d{4})/);
          if (match) academicStartYear.value = parseInt(match[1]);
        }
        if (!academicStartYear.value && activeYear.start_date) {
          academicStartYear.value = new Date(activeYear.start_date).getFullYear();
        }

        if (activeAcademicYearId.value) {
          const classes = await academicYearService.getClassesByAcademicYear(activeAcademicYearId.value);
          const classCodes = new Set(
            (classes || [])
              .flatMap(c => getClassCodeAliases(c?.code))
              .filter(Boolean)
          );
          activeYearClassCodes.value = classCodes.size > 0 ? classCodes : null;
        } else {
          activeYearClassCodes.value = null;
        }
      } else {
        activeAcademicYearId.value = null;
        activeYearClassCodes.value = null;
      }
    } catch (e) {
      console.warn('⚠️ Impossible de charger l\'année académique:', e);
      activeAcademicYearId.value = null;
      activeYearClassCodes.value = null;
    }

    // 4. Un seul instantané paginé alimente toutes les agrégations du dashboard.
    if (activeYearClassCodes.value?.size > 0) {
      await refreshPlanningSnapshot();
    } else {
      planningSlotsSnapshot.value = [];
    }

    // 5. Charger les enseignants sans relire planning_time_slots.
    if (myModules.value.length > 0) {
      myTeachers.value = await getModulesTeachers(myModules.value, planningSlotsSnapshot.value);
      console.log('👨‍🏫 Mes enseignants:', myTeachers.value.length);
    } else {
      myTeachers.value = [];
      postulationRows.value = [];
    }

    // 6. Calculer les stats de mes modules.
    const stats = calculateStats(myModules.value, myTeachers.value);
    modulesCount.value = stats.modulesCount;
    totalHours.value = stats.totalHours;
    activeModulesCount.value = stats.modulesByYear[1] || 0;
    draftModulesCount.value = stats.modulesByYear[2] || 0;
    archivedModulesCount.value = stats.modulesByYear[3] || 0;

    // 7. Calculer heures assignées.
    hoursAssigned.value = myTeachers.value.reduce((sum, t) => sum + (t.totalHours || 0), 0);
    hoursPlanned.value = totalHours.value;
    completionPercent.value = hoursPlanned.value > 0
      ? Math.round((hoursAssigned.value / hoursPlanned.value) * 100)
      : 0;

    // 8. Identifier modules sans enseignants.
    modulesWithoutTeachers.value = myModules.value.filter(m => {
      const moduleTeachers = myTeachers.value.filter(t =>
        t.courses?.some(c => c.moduleId === m.id)
      );
      return moduleTeachers.length === 0;
    });

    // 9. Calculer la vue d'ensemble et les postulations depuis le même instantané.
    await loadPlanningOverview();
    if (myModules.value.length > 0 && activeYearClassCodes.value?.size > 0) {
      await loadRmPostulationVotes();
      await loadRecentAssignments();
    } else {
      postulationRows.value = [];
      recentPostulationAssignments.value = [];
    }
    
    // Sélectionner la semaine courante
    const nowW = new Date()
    const jan4 = new Date(nowW.getFullYear(), 0, 4)
    const jan4Day = jan4.getDay() || 7
    const week1Monday = new Date(jan4)
    week1Monday.setDate(jan4.getDate() - jan4Day + 1)
    const diffW = Math.floor((nowW - week1Monday) / (7 * 24 * 60 * 60 * 1000))
    const currentWeek = diffW + 1
    if (currentWeek >= 1 && currentWeek <= 53) {
      mySlotsWeek.value = currentWeek
      loadMySlots()
    }
    // Pré-charger tous les slots pour l'export ICS
    loadAllMySlots();
    loadDataQuality();
    generateAlerts();
    
    console.log('✅ Données RM chargées');
  } catch (error) {
    console.error('❌ Erreur chargement données RM:', error);
  } finally {
    loading.value = false;
  }
}

const refreshDashboard = async () => {
  if (refreshInProgress.value) return;
  refreshInProgress.value = true;
  try {
    await loadRMData();
  } finally {
    refreshInProgress.value = false;
  }
};

const handleVisibilityChange = () => {
  if (document.visibilityState === 'visible') {
    refreshDashboard();
  }
};

const handleWindowFocus = () => {
  refreshDashboard();
};

onMounted(() => {
  refreshDashboard();
  refreshIntervalId = window.setInterval(refreshDashboard, AUTO_REFRESH_MS);
  window.addEventListener('focus', handleWindowFocus);
  document.addEventListener('visibilitychange', handleVisibilityChange);
});

onUnmounted(() => {
  if (refreshIntervalId) {
    clearInterval(refreshIntervalId);
    refreshIntervalId = null;
  }
  window.removeEventListener('focus', handleWindowFocus);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
});

function manageModule(module) {
  console.log('Gérer module:', module);
  // Rediriger vers la page de gestion du module (à créer)
  router.push(`/admin/modules/${module.id}/manage`);
}

function viewPlanning(module) {
  console.log('Voir planning du module:', module);
  // Rediriger vers le planning avec filtre sur ce module
  router.push(`/admin/planning?module=${module.id}`);
}

function dismissAlert(alert) {
  alerts.value = alerts.value.filter(a => a.id !== alert.id);
}

function goToModule(moduleId) {
  router.push(`/admin/modules/${moduleId}/manage`);
}

function openWorkloadDiagnostics() {
  router.push('/admin/soins-infirmiers/feuille-de-charges');
}

/**
 * Charge le profil utilisateur pour récupérer le display_name
 */
async function loadUserProfile() {
  try {
    const userId = authStore.user?.id || authStore.user?.uid
    if (!userId) return
    const { data } = await supabase
      .from('user_profiles')
      .select('display_name, forname, family_name, email')
      .eq('user_id', userId)
      .single()
    if (data) {
      userDisplayName.value = data.display_name || `${data.forname || ''} ${data.family_name || ''}`.trim() || data.email || ''
      userNameVariants.value = buildUserNameVariants({
        displayName: data.display_name,
        forname: data.forname,
        familyName: data.family_name,
        email: data.email || authStore.user?.email
      })
    }
  } catch (err) {
    console.warn('Profil utilisateur non trouvé:', err)
    userDisplayName.value = authStore.user?.email || ''
    userNameVariants.value = buildUserNameVariants({
      displayName: authStore.user?.displayName,
      forname: authStore.user?.forname,
      familyName: authStore.user?.family_name,
      email: authStore.user?.email
    })
  }
}

function normalizeLoose(str) {
  if (!str) return ''
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[._-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

function buildUserNameVariants({ displayName, forname, familyName, email }) {
  const variants = new Set()
  const add = (value) => {
    const normalized = normalizeLoose(value)
    if (normalized) variants.add(normalized)
  }

  add(displayName)
  add(`${forname || ''} ${familyName || ''}`.trim())
  add(`${familyName || ''} ${forname || ''}`.trim())
  add(email)

  if (email) {
    const emailParts = String(email).split('@')
    add(emailParts[0])
  }

  return Array.from(variants)
}

function extractTeacherEntries(rawTeachers) {
  if (!rawTeachers) return []

  if (Array.isArray(rawTeachers)) {
    return rawTeachers
      .map(t => (typeof t === 'string' ? t : t?.name || t?.display_name || ''))
      .filter(Boolean)
  }

  if (typeof rawTeachers === 'string') {
    return rawTeachers
      .split(/[;,|]/)
      .map(s => s.trim())
      .filter(Boolean)
  }

  return []
}

function isMyTeacherEntry(entry) {
  const entryNorm = normalizeLoose(entry)
  if (!entryNorm) return false

  const variants = userNameVariants.value.length > 0
    ? userNameVariants.value
    : buildUserNameVariants({
        displayName: userDisplayName.value,
        forname: authStore.user?.forname,
        familyName: authStore.user?.family_name,
        email: authStore.user?.email
      })

  return variants.some(v => entryNorm === v || entryNorm.includes(v) || v.includes(entryNorm))
}

function computeSlotHours(startTime, endTime) {
  if (!startTime || !endTime) return 0
  const [sh, sm] = String(startTime).split(':').map(Number)
  const [eh, em] = String(endTime).split(':').map(Number)
  if ([sh, sm, eh, em].some(Number.isNaN)) return 0
  const diff = (eh + (em / 60)) - (sh + (sm / 60))
  return diff > 0 ? diff : 0
}

/**
 * Filtre les slots où l'utilisateur est dans la liste des enseignants
 */
function filterMySlots(slots) {
  if (!userDisplayName.value && !authStore.user?.email) return []
  return (slots || []).filter(s => {
    const teacherEntries = extractTeacherEntries(s.teachers)
    if (teacherEntries.length === 0) return false
    return teacherEntries.some(isMyTeacherEntry)
  })
}

/**
 * Charge les cours de l'enseignant pour la semaine sélectionnée
 */
function loadMySlots() {
  if (!mySlotsWeek.value) return
  loadingMySlots.value = true
  try {
    mySlots.value = filterMySlots(planningSlotsSnapshot.value)
      .filter(slot => Number(slot?.week_number) === Number(mySlotsWeek.value))
      .sort((left, right) =>
        Number(left?.day_index ?? 99) - Number(right?.day_index ?? 99)
        || String(left?.start_time || '').localeCompare(String(right?.start_time || ''))
      )
  } catch (err) {
    console.error('Erreur chargement mes cours:', err)
    mySlots.value = []
  } finally {
    loadingMySlots.value = false
  }
}

/**
 * Charge TOUS les cours de l'année pour l'export ICS
 */
function loadAllMySlots() {
  try {
    allMySlots.value = filterMySlots(planningSlotsSnapshot.value)
      .sort((left, right) =>
        Number(left?.week_number ?? 99) - Number(right?.week_number ?? 99)
        || Number(left?.day_index ?? 99) - Number(right?.day_index ?? 99)
        || String(left?.start_time || '').localeCompare(String(right?.start_time || ''))
      )
  } catch (err) {
    console.error('Erreur chargement tous mes cours:', err)
    allMySlots.value = []
  }
}

function loadDataQuality() {
  dataQualityLoading.value = true;
  try {
    const moduleCodes = Array.from(new Set(myModules.value.map(m => m.code).filter(Boolean)));
    if (moduleCodes.length === 0) {
      dataQuality.value = null;
      return;
    }

    const scopedSlots = filterPlanningSlotsByModules(planningSlotsSnapshot.value, moduleCodes);
    const result = analyzePlanningDataQuality(scopedSlots, { includeRows: true });
    if (!result) {
      dataQuality.value = null;
      return;
    }

    const filteredRows = result.rows || [];
    const summary = result.summary;

    dataQuality.value = {
      fetchedSlots: filteredRows.length,
      summary,
      rows: filteredRows,
      generatedAt: result.generatedAt
    };

    console.info('[DashboardRM] DataQuality scan', {
      fetchedSlots: filteredRows.length,
      missingCourseLink: summary.missingCourseLink,
      missingTeachers: summary.teacherIssueSlots || 0,
      missingActivity: summary.missingActivity,
      missingRoom: summary.missingRoom,
      invalidTime: summary.invalidTime,
      missingTime: summary.missingTime
    });
  } catch (error) {
    console.error('Erreur diagnostic qualité planning (RM):', error);
    dataQuality.value = null;
  } finally {
    dataQualityLoading.value = false;
  }
}

/**
 * Parse une date au format DD.MM.YYYY en objet Date
 */
function parseDateDDMMYYYY(dateStr) {
  if (!dateStr) return null
  const parts = dateStr.split('.')
  if (parts.length !== 3) return null
  return new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]))
}

/**
 * Formate une date+heure en format ICS (YYYYMMDDTHHMMSS)
 */
function toICSDateTime(dateObj, timeStr) {
  if (!dateObj || !timeStr) return ''
  const y = dateObj.getFullYear()
  const m = String(dateObj.getMonth() + 1).padStart(2, '0')
  const d = String(dateObj.getDate()).padStart(2, '0')
  const [hh, mm] = timeStr.split(':')
  return `${y}${m}${d}T${(hh || '00').padStart(2, '0')}${(mm || '00').padStart(2, '0')}00`
}

/**
 * Exporte tous les cours de l'enseignant en fichier .ics pour Outlook
 */
async function exportMyCoursesICS() {
  if (allMySlots.value.length === 0) {
    await loadAllMySlots()
    if (allMySlots.value.length === 0) return
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HEdS//Planning//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:Mes cours HEdS`
  ]

  const now = new Date()
  const stamp = `${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}T${String(now.getHours()).padStart(2,'0')}${String(now.getMinutes()).padStart(2,'0')}${String(now.getSeconds()).padStart(2,'0')}`

  for (const slot of allMySlots.value) {
    // Toujours recalculer la date depuis week_number + day_index (la date stockée en base peut être obsolète)
    let dateObj = null
    if (slot.week_number && slot.day_index != null) {
      const dateStr = planningService.getDateForWeekAndDay(slot.week_number, slot.day_index, academicStartYear.value)
      dateObj = parseDateDDMMYYYY(dateStr)
    }
    // Fallback sur la date stockée si le recalcul a échoué
    if (!dateObj) {
      dateObj = parseDateDDMMYYYY(slot.date)
    }
    if (!dateObj || !slot.start_time || !slot.end_time) continue

    const dtStart = toICSDateTime(dateObj, slot.start_time)
    const dtEnd = toICSDateTime(dateObj, slot.end_time)

    const moduleLabel = getSlotModuleLabel(slot.module_code)
    const summary = `${moduleLabel}${slot.course_title ? ' — ' + slot.course_title : ''}`
    const classCode = slot.class_code?.toUpperCase() || ''
    const description = [
      `Module: ${moduleLabel}`,
      slot.course_title ? `Cours: ${slot.course_title}` : '',
      slot.activity ? `Activité: ${slot.activity}` : '',
      `Classe: ${classCode}`,
      slot.teachers?.length ? `Enseignants: ${slot.teachers.join(', ')}` : '',
      slot.notes ? `Notes: ${slot.notes}` : ''
    ].filter(Boolean).join('\\n')

    const location = slot.room || ''
    const uid = `${slot.id || dtStart}-${classCode}@heds-planning`

    lines.push('BEGIN:VEVENT')
    lines.push(`UID:${uid}`)
    lines.push(`DTSTAMP:${stamp}`)
    lines.push(`DTSTART:${dtStart}`)
    lines.push(`DTEND:${dtEnd}`)
    lines.push(`SUMMARY:${summary.replace(/[,;]/g, ' ')}`)
    lines.push(`DESCRIPTION:${description}`)
    if (location) lines.push(`LOCATION:${location.replace(/[,;]/g, ' ')}`)
    lines.push(`CATEGORIES:HEdS,${classCode}`)
    lines.push('END:VEVENT')
  }

  lines.push('END:VCALENDAR')

  const icsContent = lines.join('\r\n')
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' })
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `mes-cours-heds-${userDisplayName.value.replace(/\s+/g, '-').toLowerCase() || 'export'}.ics`
  link.click()
  window.URL.revokeObjectURL(url)
}

/**
 * Charge la vue d'ensemble du planning pour tous les modules
 */
async function loadPlanningOverview() {
  if (myModules.value.length === 0) return;
  
  loadingPlanning.value = true;
  try {
    const moduleCodes = myModules.value.map(m => m.code).filter(Boolean);
    
    // Les seules lectures restantes concernent des tables métier distinctes.
    const [validationsResult, budgetsResult] = await Promise.all([
      supabase.from('planning_validations').select('*').in('module_code', moduleCodes),
      supabase.from('module_hours_budget').select('*').in('module_code', moduleCodes)
    ]);
    if (validationsResult.error) throw validationsResult.error;
    if (budgetsResult.error) throw budgetsResult.error;

    const validations = validationsResult.data || [];
    const budgets = budgetsResult.data || [];
    
    const validatedCount = validations.filter(v => v.status === 'validated').length;
    const pendingCount = validations.filter(v => v.status === 'pending').length;
    const totalModules = myModules.value.length;
    
    planningStats.value.validatedPercent = totalModules > 0 ? Math.round((validatedCount / totalModules) * 100) : 0;
    planningStats.value.pendingCount = pendingCount;
    
    // Les créneaux viennent de l'instantané unique et les conflits sont regroupés
    // par semaine/jour avant comparaison.
    const slotsList = filterPlanningSlotsByModules(planningSlotsSnapshot.value, moduleCodes);
    planningStats.value.conflictsCount = countPlanningTeacherConflicts(slotsList);

    const plannedHours = calculatePlanningHours(slotsList);
    
    const budgetHours = budgets.reduce((sum, b) => sum + (b.planned_hours || 0), 0) ||
                        myModules.value.reduce((sum, m) => sum + (m.heures_contact || 0), 0);
    
    planningStats.value.hoursDiff = Math.round((plannedHours - budgetHours) * 10) / 10;
    
    // 4. Identifier les modules avec problèmes
    const issues = [];
    
    myModules.value.forEach(m => {
      const moduleSlots = slotsList.filter(s => s.module_code === m.code);
      const moduleValidation = validations.find(v => v.module_code === m.code);
      
      // Pas de planning
      if (moduleSlots.length === 0) {
        issues.push({
          moduleId: m.id,
          moduleName: m.title,
          type: 'Sans planning',
          severity: 'danger',
          details: 'Aucune séance planifiée'
        });
      }
      
      // En attente de validation
      if (moduleValidation?.status === 'pending') {
        issues.push({
          moduleId: m.id,
          moduleName: m.title,
          type: 'En attente',
          severity: 'warning',
          details: 'Validation en attente'
        });
      }
      
      // Heures insuffisantes
      const moduleHours = calculatePlanningHours(moduleSlots);
      const expectedHours = m.heures_contact || 0;
      if (expectedHours > 0 && moduleHours < expectedHours * 0.8) {
        issues.push({
          moduleId: m.id,
          moduleName: m.title,
          type: 'Heures manquantes',
          severity: 'info',
          details: `${Math.round(moduleHours)}h / ${expectedHours}h prévues`
        });
      }
    });
    
    modulesWithIssues.value = issues;
    
  } catch (error) {
    console.error('Erreur chargement planning overview:', error);
  } finally {
    loadingPlanning.value = false;
  }
}

/**
 * Génère les alertes dynamiques basées sur les données
 */
function generateAlerts() {
  const newAlerts = [];
  let alertId = 1;
  
  // Alerte: Modules sans enseignant
  if (modulesWithoutTeachers.value.length > 0) {
    newAlerts.push({
      id: alertId++,
      type: 'warning',
      icon: 'pi pi-exclamation-triangle',
      title: `${modulesWithoutTeachers.value.length} module(s) sans enseignant`,
      message: modulesWithoutTeachers.value.map(m => m.title).slice(0, 3).join(', ') + 
               (modulesWithoutTeachers.value.length > 3 ? '...' : '')
    });
  }
  
  // Alerte: Faible taux d'assignation
  if (completionPercent.value < 50 && myModules.value.length > 0) {
    newAlerts.push({
      id: alertId++,
      type: 'danger',
      icon: 'pi pi-times-circle',
      title: 'Taux d\'assignation faible',
      message: `Seulement ${completionPercent.value}% des heures sont assignées (${hoursAssigned.value}h / ${hoursPlanned.value}h)`
    });
  } else if (completionPercent.value >= 50 && completionPercent.value < 80) {
    newAlerts.push({
      id: alertId++,
      type: 'info',
      icon: 'pi pi-info-circle',
      title: 'Assignation en cours',
      message: `${completionPercent.value}% des heures assignées - continuez !`
    });
  }
  
  // Alerte: Tous les modules assignés
  if (completionPercent.value >= 80 && myModules.value.length > 0) {
    newAlerts.push({
      id: alertId++,
      type: 'success',
      icon: 'pi pi-check-circle',
      title: 'Bonne progression !',
      message: `${completionPercent.value}% des heures sont assignées`
    });
  }
  
  // Alerte: Aucun module
  if (myModules.value.length === 0) {
    newAlerts.push({
      id: alertId++,
      type: 'info',
      icon: 'pi pi-info-circle',
      title: 'Aucun module assigné',
      message: 'Contactez l\'administrateur pour vous assigner des modules en tant que responsable ou coordinateur'
    });
  }
  
  if (dataQualityAlertItems.value.length > 0) {
    dataQualityAlertItems.value.forEach(dq => {
      newAlerts.push({
        id: alertId++,
        type: dq.severity || 'info',
        icon: dq.icon || 'pi pi-shield',
        title: dq.title,
        message: dq.message
      });
    });
  }

  alerts.value = newAlerts;
}
</script>

<style scoped>
/* ═══════════════════════════════════════════
   DASHBOARD RM — DESIGN SYSTEM
   ═══════════════════════════════════════════ */

.dashboard-rm { padding: 1.5rem 2rem; }
.dashboard-grid { display: flex; flex-direction: column; gap: 1.5rem; }

/* ── Loading ── */
.loading-container { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 400px; gap: 1rem; }
.loading-container p { color: var(--text-color-secondary); font-size: 1.1rem; }

/* ═══ STAT CARDS ═══ */
.stats-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1rem; }

.stat-card {
  position: relative; overflow: hidden;
  background: var(--surface-card); border-radius: 1rem; padding: 1.25rem 1.5rem;
  display: flex; align-items: center; gap: 1rem;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
  border-top: 3px solid transparent; transition: transform 0.2s, box-shadow 0.2s;
}
.stat-card:hover { transform: translateY(-2px); box-shadow: 0 6px 16px rgba(0,0,0,0.08); }
.stat-card--blue   { border-top-color: #3b82f6; }
.stat-card--emerald { border-top-color: #10b981; }
.stat-card--amber  { border-top-color: #f59e0b; }
.stat-card--red    { border-top-color: #ef4444; }

.stat-card__icon {
  width: 48px; height: 48px; border-radius: 12px;
  display: flex; align-items: center; justify-content: center;
  color: white; font-size: 1.25rem; flex-shrink: 0;
}
.stat-card--blue .stat-card__icon   { background: #3b82f6; }
.stat-card--emerald .stat-card__icon { background: #10b981; }
.stat-card--amber .stat-card__icon  { background: #f59e0b; }
.stat-card--red .stat-card__icon    { background: #ef4444; }

.stat-card__body { display: flex; flex-direction: column; min-width: 0; }
.stat-card__value { font-size: 1.6rem; font-weight: 800; color: var(--text-color); line-height: 1.1; }
.stat-card__label { font-size: 0.8rem; color: var(--text-color-secondary); margin-top: 2px; text-transform: uppercase; letter-spacing: 0.03em; }
.stat-card__badges { display: flex; gap: 0.35rem; margin-top: 0.5rem; flex-wrap: wrap; }

.stat-pill {
  font-size: 0.7rem; padding: 2px 8px; border-radius: 10px; font-weight: 600; white-space: nowrap;
}
.stat-pill--green { background: #dcfce7; color: #16a34a; }
.stat-pill--amber { background: #fef3c7; color: #d97706; }
.stat-pill--slate { background: #f1f5f9; color: #64748b; }

.progress-track { width: 100%; height: 6px; background: var(--surface-200); border-radius: 3px; overflow: hidden; margin-top: 0.5rem; }
.progress-track__fill { height: 100%; border-radius: 3px; background: currentColor; transition: width 0.5s ease; }
.stat-card--emerald .progress-track__fill { background: #10b981; }
.stat-card--amber .progress-track__fill { background: #f59e0b; }
.stat-card--red .progress-track__fill { background: #ef4444; }

/* ═══ CARD SECTION (shared wrapper) ═══ */
.card-section {
  background: var(--surface-card); border-radius: 1rem; padding: 1.5rem;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.card-section--accent { border-left: 4px solid #3b82f6; }

.card-section__header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem; margin-bottom: 1.25rem; }
.card-section__title { display: flex; align-items: center; gap: 0.5rem; }
.card-section__title i { font-size: 1.1rem; color: var(--primary-text-color, var(--primary-color)); }
.card-section__title h3 { margin: 0; font-size: 1.05rem; font-weight: 700; color: var(--text-color); }
.card-section__toolbar { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }

/* ═══ MODULES GRID ═══ */
.modules-grid { display: flex; flex-direction: column; gap: 0.75rem; }

.module-card {
  display: flex; align-items: center; gap: 1rem; padding: 1rem 1.25rem;
  background: var(--surface-ground); border-radius: 0.75rem;
  border: 1px solid var(--surface-border); transition: all 0.25s;
}
.module-card:hover { border-color: var(--primary-color); box-shadow: 0 4px 12px rgba(0,0,0,0.08); transform: translateY(-1px); }

.module-card__left { flex-shrink: 0; }
.module-card__number {
  display: flex; align-items: center; justify-content: center;
  width: 56px; height: 56px; border-radius: 14px;
  background: linear-gradient(135deg, var(--primary-color), #6366f1);
  color: white; font-weight: 800; font-size: 1.3rem;
}
.module-card__body { flex: 1; min-width: 0; }
.module-card__title { margin: 0 0 0.35rem; font-size: 1rem; font-weight: 600; color: var(--text-color); }
.module-card__tags { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
.module-card__detail { font-size: 0.8rem; color: var(--text-color-secondary); }
.module-card__roles { display: flex; gap: 0.35rem; margin-top: 0.35rem; }
.module-card__actions { display: flex; gap: 0.5rem; flex-shrink: 0; }

/* ═══ WEEK CALENDAR ═══ */
.week-calendar { display: grid; grid-template-columns: repeat(5, 1fr); gap: 0.5rem; min-height: 200px; }

.week-col { display: flex; flex-direction: column; }

.week-col__head {
  display: flex; flex-direction: column; align-items: center; gap: 2px;
  padding: 0.6rem 0.25rem; background: var(--surface-100); border-radius: 8px 8px 0 0;
  border-bottom: 2px solid var(--primary-color);
}
.week-col__day { font-weight: 700; font-size: 0.85rem; color: var(--text-color); }
.week-col__date { font-size: 0.7rem; color: var(--text-color-secondary); }

.week-col__body {
  flex: 1; display: flex; flex-direction: column; gap: 0.4rem;
  padding: 0.5rem 0.25rem; background: var(--surface-50); border-radius: 0 0 8px 8px;
  min-height: 120px;
}

.week-col__empty {
  flex: 1; display: flex; align-items: center; justify-content: center;
  color: var(--surface-400); font-size: 1.2rem;
}

.cal-card {
  padding: 0.5rem 0.6rem; border-radius: 8px;
  background: var(--surface-card); border-left: 4px solid var(--primary-color);
  box-shadow: 0 1px 3px rgba(0,0,0,0.06);
  transition: all 0.15s; cursor: default;
}
.cal-card:hover { box-shadow: 0 3px 10px rgba(0,0,0,0.1); transform: translateY(-1px); }

.cal-card__time { font-size: 0.7rem; font-weight: 700; color: var(--primary-text-color, var(--primary-color)); margin-bottom: 2px; }
.cal-card__module { font-size: 0.8rem; font-weight: 700; color: var(--text-color); line-height: 1.2; }
.cal-card__course { font-size: 0.72rem; color: var(--text-color-secondary); line-height: 1.2; margin-top: 1px; }
.cal-card__activity { font-size: 0.68rem; color: var(--text-color-secondary); font-style: italic; }
.cal-card__footer { display: flex; gap: 0.3rem; flex-wrap: wrap; margin-top: 0.35rem; }
.cal-card__footer :deep(.p-tag) { font-size: 0.65rem; padding: 1px 6px; }

/* ═══ COURSES TIMELINE (all-courses view) ═══ */
.courses-timeline { display: flex; flex-direction: column; gap: 1rem; }

.day-block__header {
  display: flex; align-items: center; gap: 0.75rem;
  padding: 0.5rem 0.75rem; background: var(--surface-100); border-radius: 8px;
}
.day-block__name { font-weight: 700; font-size: 0.95rem; }
.day-block__date { font-size: 0.8rem; color: var(--text-color-secondary); }

.day-block__slots { display: flex; flex-direction: column; gap: 0.4rem; margin-top: 0.5rem; padding-left: 0.5rem; }

.rm-postulation-table-wrap {
  overflow-x: auto;
}

.rm-postulation-table {
  width: 100%;
  border-collapse: collapse;
  min-width: 880px;
}

.rm-postulation-table th,
.rm-postulation-table td {
  padding: 0.65rem 0.5rem;
  border-bottom: 1px solid var(--surface-border);
  vertical-align: top;
}

.rm-postulation-table th {
  font-size: 0.8rem;
  color: var(--text-color-secondary);
  text-transform: uppercase;
  letter-spacing: 0.03em;
  font-weight: 700;
}

.rm-voters-list {
  display: flex;
  gap: 0.35rem;
  flex-wrap: wrap;
}

.rm-postulation-select {
  min-width: 240px;
}

.rm-course-title {
  margin-top: 0.3rem;
  max-width: 30rem;
  color: var(--text-color);
  font-size: 0.84rem;
  line-height: 1.35;
}

.rm-assignment-history {
  margin-top: 1.25rem;
  padding-top: 1.1rem;
  border-top: 1px solid var(--surface-border);
}

.rm-assignment-history__heading,
.rm-assignment-history__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.rm-assignment-history__heading p {
  margin: 0.25rem 0 0;
  color: var(--text-color-secondary);
  font-size: 0.82rem;
}

.rm-assignment-history__list {
  display: grid;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

.rm-assignment-history__item {
  padding: 0.75rem 0.85rem;
  border: 1px solid var(--surface-border);
  border-radius: 0.75rem;
  background: var(--surface-ground);
}

.rm-assignment-history__item > div {
  display: grid;
  gap: 0.15rem;
  min-width: 0;
}

.rm-assignment-history__item span,
.rm-assignment-history__item small {
  overflow-wrap: anywhere;
  color: var(--text-color-secondary);
}

.rm-assignment-history__item small {
  font-size: 0.76rem;
}

.slot-row {
  display: flex; align-items: center; gap: 0.75rem;
  padding: 0.6rem 1rem; background: var(--surface-ground); border-radius: 8px;
  transition: all 0.15s;
}
.slot-row:hover { box-shadow: 0 2px 8px rgba(0,0,0,0.07); transform: translateX(2px); }

.slot-row__time { display: flex; flex-direction: column; align-items: center; min-width: 52px; font-size: 0.8rem; color: var(--text-color-secondary); gap: 1px; }
.slot-row__time strong { font-size: 0.95rem; color: var(--text-color); }

.slot-row__bar { width: 4px; height: 36px; border-radius: 2px; flex-shrink: 0; }

.slot-row__content { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.slot-row__content strong { font-size: 0.9rem; }
.slot-row__course { font-size: 0.8rem; color: var(--text-color-secondary); }
.slot-row__activity { font-size: 0.75rem; color: var(--text-color-secondary); font-style: italic; }

.slot-row__tags { display: flex; gap: 0.4rem; align-items: center; flex-shrink: 0; }

/* ═══ QUICK ACTIONS TILES ═══ */
.quick-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1rem; }

.quick-tile {
  display: flex; flex-direction: column; align-items: center; gap: 0.75rem;
  padding: 1.25rem 1rem; border-radius: 1rem; cursor: pointer;
  background: var(--surface-ground); border: 1px solid var(--surface-border);
  transition: all 0.25s;
  color: inherit;
  text-decoration: none;
}
.quick-tile:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 3px; }
.quick-tile:hover { transform: translateY(-3px); box-shadow: 0 8px 20px rgba(0,0,0,0.1); border-color: var(--primary-color); }

.quick-tile__icon {
  width: 48px; height: 48px; border-radius: 14px;
  display: flex; align-items: center; justify-content: center;
  color: white; font-size: 1.25rem;
}
.quick-tile__label { font-size: 0.85rem; font-weight: 600; color: var(--text-color); text-align: center; }

/* ═══ TWO COLUMN LAYOUT ═══ */
.two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; }

/* ═══ PEOPLE LIST ═══ */
.people-list { display: flex; flex-direction: column; gap: 0.5rem; }
.people-list--scroll { max-height: 400px; overflow-y: auto; }

.people-row {
  display: flex; align-items: center; gap: 0.75rem;
  padding: 0.6rem 0.75rem; border-radius: 8px; transition: background 0.15s;
}
.people-row:hover { background: var(--surface-100); }
.people-row--compact { padding: 0.4rem 0.75rem; }

.people-row__avatar {
  width: 40px; height: 40px; border-radius: 50%;
  background: linear-gradient(135deg, #e0e7ff, #c7d2fe);
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0; overflow: hidden;
}
.people-row__avatar--sm { width: 32px; height: 32px; }
.people-row__avatar img { width: 100%; height: 100%; object-fit: cover; }
.people-row__avatar i { font-size: 1rem; color: #6366f1; }

.people-row__info { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.people-row__info strong { font-size: 0.9rem; color: var(--text-color); }
.people-row__info span { font-size: 0.8rem; color: var(--text-color-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.people-row__info small { font-size: 0.75rem; color: var(--text-color-secondary); }

.people-row__end { display: flex; align-items: center; gap: 0.5rem; flex-shrink: 0; }

.hours-pill {
  background: linear-gradient(135deg, var(--primary-color), #6366f1);
  color: white; padding: 3px 10px; border-radius: 10px; font-size: 0.8rem; font-weight: 700;
}

/* ═══ RESPONSABLES ═══ */
.responsables-grid { display: flex; flex-direction: column; gap: 0.75rem; max-height: 500px; overflow-y: auto; }

.responsable-card {
  background: var(--surface-ground); border-radius: 10px; padding: 0.75rem 1rem;
  border: 1px solid var(--surface-border);
}
.responsable-card__header {
  display: flex; align-items: center; gap: 0.5rem;
  padding-bottom: 0.5rem; margin-bottom: 0.5rem; border-bottom: 1px solid var(--surface-border);
}
.responsable-card__header i { color: var(--primary-text-color, var(--primary-color)); }
.responsable-card__header strong { font-size: 0.9rem; }

.responsable-card__modules { display: flex; flex-direction: column; gap: 0.35rem; }

.mini-module {
  display: flex; align-items: center; gap: 0.5rem;
  padding: 0.35rem 0.5rem; border-radius: 6px; border-left: 3px solid var(--primary-color);
  background: var(--surface-card); transition: transform 0.15s;
}
.mini-module:hover { transform: translateX(3px); }
.mini-module__num { font-weight: 800; color: var(--primary-text-color, var(--primary-color)); font-size: 0.85rem; min-width: 28px; }
.mini-module__title { font-size: 0.82rem; color: var(--text-color); }

/* ═══ PLANNING CIRCLES ═══ */
.planning-circles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1rem; margin-bottom: 1rem; }

.plan-circle { display: flex; flex-direction: column; align-items: center; gap: 0.4rem; }
.plan-circle span { font-size: 0.8rem; color: var(--text-color-secondary); }

.plan-circle__ring {
  width: 56px; height: 56px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  font-weight: 800; font-size: 0.85rem; color: white;
}
.ring--green { background: #10b981; }
.ring--amber { background: #f59e0b; }
.ring--red   { background: #ef4444; }
.ring--blue  { background: #3b82f6; }

.issues-list { border-top: 1px solid var(--surface-border); padding-top: 0.75rem; display: flex; flex-direction: column; gap: 0.4rem; }
.issue-row {
  display: flex; align-items: center; gap: 0.5rem;
  padding: 0.4rem 0.6rem; border-radius: 6px; background: var(--surface-50);
  font-size: 0.85rem; transition: background 0.15s;
}
.issue-row:hover { background: var(--surface-100); }
.issue-row__detail { margin-left: auto; font-size: 0.8rem; color: var(--text-color-secondary); }

/* ═══ ALERTS ═══ */
.alerts-stack { display: flex; flex-direction: column; gap: 0.5rem; }

.alert-card {
  display: flex; align-items: flex-start; gap: 0.75rem;
  padding: 0.85rem 1rem; border-radius: 10px; border-left: 4px solid transparent;
}
.alert-card--warning { background: #fffbeb; border-left-color: #f59e0b; }
.alert-card--warning .alert-card__icon { color: #f59e0b; }
.alert-card--info    { background: #eff6ff; border-left-color: #3b82f6; }
.alert-card--info .alert-card__icon    { color: #3b82f6; }
.alert-card--danger,
.alert-card--error   { background: #fef2f2; border-left-color: #ef4444; }
.alert-card--danger .alert-card__icon,
.alert-card--error .alert-card__icon   { color: #ef4444; }
.alert-card--success { background: #f0fdf4; border-left-color: #10b981; }
.alert-card--success .alert-card__icon { color: #10b981; }

.alert-card__icon { font-size: 1.1rem; margin-top: 2px; }
.alert-card__body { flex: 1; display: flex; flex-direction: column; gap: 2px; }
.alert-card__body strong { font-size: 0.9rem; color: var(--text-color); }
.alert-card__body span { font-size: 0.82rem; color: var(--text-color-secondary); }

.no-alerts-banner {
  display: flex; align-items: center; gap: 0.75rem;
  padding: 1rem; background: #f0fdf4; border-radius: 10px; color: #16a34a;
}
.no-alerts-banner i { font-size: 1.25rem; }

/* ═══ EMPTY STATES ═══ */
.empty-state { text-align: center; padding: 2rem; color: var(--text-color-secondary); }
.empty-state i { font-size: 2.5rem; margin-bottom: 0.75rem; opacity: 0.35; display: block; }
.empty-state small { color: var(--text-color-secondary); font-size: 0.85rem; }

.empty-state-small { text-align: center; padding: 2rem 1rem; color: var(--text-color-secondary); }
.empty-state-small i { font-size: 2rem; opacity: 0.35; display: block; margin-bottom: 0.5rem; }
.empty-state-small p { margin: 0; font-size: 0.9rem; }

/* ═══ UTILITIES ═══ */
.ml-2 { margin-left: 0.5rem; }
.ml-auto { margin-left: auto; }
.mr-2 { margin-right: 0.5rem; }

/* ═══ RESPONSIVE ═══ */
@media (max-width: 1200px) {
  .stats-row { grid-template-columns: repeat(2, 1fr); }
  .quick-grid { grid-template-columns: repeat(2, 1fr); }
  .week-calendar { grid-template-columns: repeat(3, 1fr); }
}

@media (max-width: 700px) {
  .rm-assignment-history__heading,
  .rm-assignment-history__item {
    align-items: stretch;
    flex-direction: column;
  }

  .rm-assignment-history__item :deep(.p-button) {
    width: 100%;
    min-height: 44px;
  }
}

@media (max-width: 768px) {
  .dashboard-rm { padding: .25rem 0 1rem; }
  .stats-row { grid-template-columns: 1fr; }
  .two-col { grid-template-columns: 1fr; }
  .quick-grid { grid-template-columns: 1fr; }
  .planning-circles { grid-template-columns: repeat(2, 1fr); }
  .week-calendar { grid-template-columns: 1fr; }
  .slot-row { flex-direction: column; align-items: flex-start; }
  .slot-row__tags { flex-wrap: wrap; }
  .card-section__header { flex-direction: column; align-items: flex-start; }
  .card-section__toolbar { width: 100%; flex-wrap: wrap; }

  .card-section {
    padding: 1rem;
  }

  .card-section__toolbar :deep(.p-button),
  .card-section__toolbar :deep(.p-dropdown),
  .card-section__toolbar :deep(.p-multiselect) {
    width: 100%;
    min-height: 44px;
  }

  .module-card {
    align-items: flex-start;
    flex-wrap: wrap;
    padding: 1rem;
  }

  .module-card__actions {
    width: 100%;
    justify-content: flex-end;
  }

  .module-card__actions :deep(.p-button) {
    min-width: 44px;
    min-height: 44px;
  }

  .rm-postulation-table-wrap {
    margin-inline: -1rem;
    padding-inline: 1rem;
    scrollbar-width: thin;
  }

  .rm-postulation-table-wrap::after {
    content: 'Faites glisser horizontalement pour voir toutes les colonnes';
    display: block;
    padding: .65rem 0 0;
    color: var(--text-color-secondary);
    font-size: .75rem;
  }

  .rm-postulation-select {
    min-width: 210px;
  }
}

@media (max-width: 480px) {
  .planning-circles { grid-template-columns: 1fr; }
  .stat-card { padding: 1rem; }
}
</style>
