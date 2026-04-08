# Analytics endpoints delegate to analytics service
from fastapi import APIRouter
from app.services import analytics_service

router = APIRouter()

@router.get("/kpi")
def kpi():
    return analytics_service.get_kpi_summary()


@router.get("/severity")
def severity():
    return analytics_service.get_severity_analysis()


@router.get("/causes")
def causes():
    return analytics_service.get_cause_analysis()


@router.get("/vehicles")
def vehicles():
    return analytics_service.get_vehicle_analysis()


@router.get("/drivers")
def drivers():
    return analytics_service.get_driver_analysis()


@router.get("/environment")
def environment():
    return analytics_service.get_environment_analysis()


@router.get("/casualties")
def casualties():
    return analytics_service.get_casualty_analysis()
